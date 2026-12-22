import { bearingDegrees, compassLabel, distanceKm } from './offlineMap';

export type TravelMode = 'walking' | 'driving';
export interface RoadNode { id: number; lat: number; lng: number }
export interface RoadEdge { from: number; to: number; km: number; name: string; way: number; mode: TravelMode }
export interface TurnRestriction { from: number; to: number; via: number; only: boolean; mode: TravelMode }
export interface RoadGraph { version: 1; nodes: RoadNode[]; edges: RoadEdge[]; restrictions: TurnRestriction[] }
export interface OsmElement { type: string; id: number; lat?: number; lon?: number; nodes?: number[]; tags?: Record<string, string>; members?: { type: string; ref: number; role: string }[] }
export interface RoadBounds { west: number; east: number; south: number; north: number }
export interface RoadRoute { coordinates: [number, number][]; km: number; startGapKm: number; endGapKm: number; steps: { instruction: string; km: number }[] }
const forbidden = new Set(['no', 'private', 'customers', 'permit', 'destination', 'agricultural', 'forestry']);
const driveHighways = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service']);
const walkHighways = new Set([...driveHighways].filter(h => !h.startsWith('motorway')).concat(['pedestrian', 'footway', 'path', 'steps', 'track', 'cycleway']));
const validPos = (n: RoadNode) => Number.isFinite(n.lat) && Number.isFinite(n.lng) && Math.abs(n.lat) <= 90 && Math.abs(n.lng) <= 180;
function canAccess(t: Record<string, string>, mode: TravelMode) {
  if (t.construction || t.proposed || t.locked === 'yes' || t['access:conditional']) return false;
  const keys = mode === 'walking' ? ['foot'] : ['motorcar', 'motor_vehicle', 'vehicle'];
  if (keys.some(k => t[k + ':conditional'])) return false;
  if (t.access === 'private' || t.access === 'permit') return false;
  const specific = keys.map(k => t[k]).find(v => v !== undefined);
  if (forbidden.has(specific || t.access)) return false;
  if (t.barrier) {
    const allowed = mode === 'walking' ? ['bollard', 'cycle_barrier', 'entrance', 'stile', 'kissing_gate', 'gate', 'lift_gate'] : ['entrance', 'gate', 'lift_gate', 'cattle_grid'];
    if (!allowed.includes(t.barrier)) return false;
  }
  return true;
}
/** Shared OSM IDs connect roads; visual crossings never create invented bridge junctions. */
export function buildRoadGraph(elements: OsmElement[], bounds: RoadBounds): RoadGraph {
  const nodes = new Map<number, RoadNode>(), nodeTags = new Map<number, Record<string, string>>();
  for (const e of elements) {
    if (e.type !== 'node') continue;
    const n = { id: e.id, lat: e.lat!, lng: e.lon! };
    if (!validPos(n) || n.lat < bounds.south || n.lat > bounds.north || n.lng < bounds.west || n.lng > bounds.east) continue;
    nodes.set(n.id, n); nodeTags.set(n.id, e.tags || {});
  }
  const restrictions: TurnRestriction[] = [], excluded = { walking: new Set<number>(), driving: new Set<number>() };
  for (const e of elements.filter(e => e.type === 'relation' && e.tags?.type === 'restriction')) {
    const t = e.tags!, from = e.members?.filter(m => m.role === 'from' && m.type === 'way') || [], to = e.members?.filter(m => m.role === 'to' && m.type === 'way') || [], via = e.members?.filter(m => m.role === 'via') || [];
    for (const mode of ['walking', 'driving'] as const) {
      if ((t.except || '').split(';').some(x => (mode === 'walking' ? ['foot'] : ['motorcar', 'motor_vehicle', 'vehicle']).includes(x.trim()))) continue;
      const value = mode === 'walking' ? t['restriction:foot'] : t['restriction:motorcar'] || t['restriction:motor_vehicle'] || t.restriction;
      const conditional = mode === 'walking' ? t['restriction:foot:conditional'] : t['restriction:conditional'] || t['restriction:motorcar:conditional'] || t['restriction:motor_vehicle:conditional'];
      if (!value && !conditional) continue;
      // Complex via-way and time-based restrictions are avoided, not silently ignored.
      if (conditional || via.length !== 1 || via[0].type !== 'node' || !to.length || !value?.match(/^(no_|only_)/)) { from.forEach(m => excluded[mode].add(m.ref)); continue; }
      if (value === 'no_u_turn') continue; // Driving search never reverses an edge at a junction.
      if (value === 'only_u_turn') { from.forEach(m => excluded[mode].add(m.ref)); continue; }
      from.forEach(f => to.forEach(o => restrictions.push({ from: f.ref, to: o.ref, via: via[0].ref, only: value.startsWith('only_'), mode })));
    }
  }
  const edges: RoadEdge[] = [], used = new Set<number>();
  for (const e of elements) {
    const t = e.tags || {};
    if (e.type !== 'way' || !e.nodes) continue;
    const name = t.name || t.ref || (t.highway === 'steps' ? 'Steps' : ['path', 'footway', 'pedestrian'].includes(t.highway) ? 'Walking path' : 'Unnamed road');
    for (const mode of ['walking', 'driving'] as const) {
      if (!(mode === 'walking' ? walkHighways : driveHighways).has(t.highway) || !canAccess(t, mode) || excluded[mode].has(e.id)) continue;
      if (mode === 'walking' && t.highway === 'cycleway' && !['yes', 'designated', 'permissive'].includes(t.foot)) continue;
      const oneWay = mode === 'walking' ? t['oneway:foot'] : t['oneway:motorcar'] ?? t['oneway:motor_vehicle'] ?? t.oneway ?? (t.junction === 'roundabout' || t.highway === 'motorway' ? 'yes' : 'no');
      if (oneWay === 'reversible' || oneWay === 'alternating' || (mode === 'driving' && Object.keys(t).some(k => k.startsWith('oneway') && k.endsWith(':conditional')))) continue;
      for (let i = 1; i < e.nodes.length; i++) {
        const a = nodes.get(e.nodes[i - 1]), b = nodes.get(e.nodes[i]);
        if (!a || !b || !canAccess(nodeTags.get(a.id)!, mode) || !canAccess(nodeTags.get(b.id)!, mode)) continue;
        const km = distanceKm(a.lat, a.lng, b.lat, b.lng); if (km <= 0) continue;
        if (oneWay !== '-1') edges.push({ from: a.id, to: b.id, km, name, way: e.id, mode });
        if (!['yes', '1', 'true'].includes(oneWay)) edges.push({ from: b.id, to: a.id, km, name, way: e.id, mode });
        used.add(a.id); used.add(b.id);
      }
    }
  }
  return { version: 1, nodes: [...nodes.values()].filter(n => used.has(n.id)), edges, restrictions };
}

class MinHeap {
  private items: { id: string; cost: number }[] = [];
  push(item: { id: string; cost: number }) {
    const a = this.items; a.push(item); let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].cost <= item.cost) break; a[i] = a[p]; i = p; } a[i] = item;
  }
  pop() {
    const a = this.items, top = a[0], last = a.pop();
    if (a.length && last) { let i = 0; while (i * 2 + 1 < a.length) { let c = i * 2 + 1; if (c + 1 < a.length && a[c + 1].cost < a[c].cost) c++; if (a[c].cost >= last.cost) break; a[i] = a[c]; i = c; } a[i] = last; } return top;
  }
  get length() { return this.items.length; }
}
/** Snap only to the nearest mapped road segment, never a faraway connected road to invent a route. */
export function routeOnRoads(graph: RoadGraph, start: { lat: number; lng: number }, end: { lat: number; lng: number }, mode: TravelMode = 'walking'): RoadRoute | null {
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const edges = graph.edges.filter(e => e.mode === mode);
  const snap = (p: { lat: number; lng: number }) => {
    let best: { edge: RoadEdge; node: RoadNode; t: number; gap: number } | null = null;
    const scale = Math.cos(p.lat * Math.PI / 180);
    for (const edge of edges) {
      const a = nodes.get(edge.from), b = nodes.get(edge.to); if (!a || !b) continue;
      const dx = (b.lng - a.lng) * scale, dy = b.lat - a.lat;
      const t = Math.max(0, Math.min(1, (((p.lng - a.lng) * scale) * dx + (p.lat - a.lat) * dy) / (dx * dx + dy * dy || 1)));
      const node = { id: 0, lat: a.lat + t * dy, lng: a.lng + t * (b.lng - a.lng) };
      const gap = distanceKm(p.lat, p.lng, node.lat, node.lng);
      if (!best || gap < best.gap) best = { edge, node, t, gap };
    }
    return best && best.gap <= 0.1 ? best : null;
  };
  const s = snap(start), d = snap(end); if (!s || !d) return null;
  // Temporary nodes split the snapped segments in every permitted direction. No off-road connectors are drawn.
  const sid = -1, did = -2; nodes.set(sid, { ...s.node, id: sid }); nodes.set(did, { ...d.node, id: did });
  const adj = new Map<number, RoadEdge[]>();
  const add = (edge: RoadEdge) => { const list = adj.get(edge.from) || []; list.push(edge); adj.set(edge.from, list); };
  edges.forEach(add);
  const onSegment = (edge: RoadEdge, snapped: typeof s) => edge.way === snapped.edge.way && (edge.from === snapped.edge.from && edge.to === snapped.edge.to || edge.from === snapped.edge.to && edge.to === snapped.edge.from);
  for (const edge of edges) {
    if (onSegment(edge, s)) {
      const dest = nodes.get(edge.to)!;
      add({ ...edge, from: sid, km: distanceKm(s.node.lat, s.node.lng, dest.lat, dest.lng) });
    }
    if (onSegment(edge, d)) {
      const origin = nodes.get(edge.from)!;
      add({ ...edge, to: did, km: distanceKm(origin.lat, origin.lng, d.node.lat, d.node.lng) });
    }
    if (onSegment(edge, s) && onSegment(edge, d)) {
      const forward = edge.from === s.edge.from;
      const dt = d.edge.from === s.edge.from ? d.t : 1 - d.t;
      if (forward ? dt >= s.t : dt <= s.t) add({ ...edge, from: sid, to: did, km: distanceKm(s.node.lat, s.node.lng, d.node.lat, d.node.lng) });
    }
  }
  const restrictionMap = new Map<string, TurnRestriction[]>();
  for (const r of graph.restrictions.filter(r => r.mode === mode)) { const key = `${r.via}:${r.from}`; const list = restrictionMap.get(key) || []; list.push(r); restrictionMap.set(key, list); }
  const initial = `${sid}:start`;
  const costs = new Map<string, number>([[initial, 0]]), previous = new Map<string, { key: string; edge: RoadEdge }>(), visited = new Set<string>();
  const states = new Map<string, { node: number; incoming?: RoadEdge }>([[initial, { node: sid }]]);
  const heap = new MinHeap(); heap.push({ id: initial, cost: 0 }); let finish: string | null = null;
  while (heap.length) {
    const { id: key } = heap.pop()!; if (visited.has(key)) continue; visited.add(key);
    const { node: id, incoming } = states.get(key)!;
    if (id === did) { finish = key; break; }
    for (const edge of adj.get(id) || []) {
      if (incoming) {
        if (mode === 'driving') {
          if (edge.to === incoming.from) continue;
          if (incoming.km > 0.001 && edge.km > 0.001) {
            const a = nodes.get(incoming.from)!, b = nodes.get(id)!, c = nodes.get(edge.to)!;
            const angle = Math.abs(((bearingDegrees(b.lat, b.lng, c.lat, c.lng) - bearingDegrees(a.lat, a.lng, b.lat, b.lng) + 540) % 360) - 180);
            if (angle > 165) continue;
          }
        }
        const rules = restrictionMap.get(`${id}:${incoming.way}`) || [];
        if (rules.some(r => !r.only && r.to === edge.way) || rules.some(r => r.only) && !rules.some(r => r.only && r.to === edge.way)) continue;
      }
      const nextKey = `${edge.to}:${edge.way}:${edge.from}`;
      const cost = costs.get(key)! + edge.km;
      if (cost >= (costs.get(nextKey) ?? Infinity)) continue;
      costs.set(nextKey, cost); previous.set(nextKey, { key, edge }); states.set(nextKey, { node: edge.to, incoming: edge });
      const n = nodes.get(edge.to)!;
      heap.push({ id: nextKey, cost: cost + distanceKm(n.lat, n.lng, d.node.lat, d.node.lng) });
    }
  }
  if (!finish) return null;
  const path: RoadEdge[] = []; let at = finish;
  while (at !== initial) { const p = previous.get(at)!; path.unshift(p.edge); at = p.key; }
  const coords: [number, number][] = [[s.node.lng, s.node.lat], ...path.map(e => { const n = nodes.get(e.to)!; return [n.lng, n.lat] as [number, number]; })];
  const steps: RoadRoute['steps'] = [];
  let priorBearing: number | null = null, priorName = '';
  for (const e of path) {
    if (e.km < 0.001) continue;
    const a = nodes.get(e.from)!, b = nodes.get(e.to)!;
    const bearing = bearingDegrees(a.lat, a.lng, b.lat, b.lng);
    const angle = priorBearing === null ? 0 : ((bearing - priorBearing + 540) % 360) - 180;
    if (!steps.length || e.name !== priorName || Math.abs(angle) > 40) {
      const turn = !steps.length ? `Head ${compassLabel(bearing)}` : Math.abs(angle) > 150 ? 'Turn around' : angle > 30 ? 'Turn right' : angle < -30 ? 'Turn left' : 'Continue';
      steps.push({ instruction: `${turn} on ${e.name}`, km: e.km });
    } else steps[steps.length - 1].km += e.km;
    priorBearing = bearing; priorName = e.name;
  }
  return { coordinates: coords, km: costs.get(finish)!, startGapKm: s.gap, endGapKm: d.gap, steps };
}
