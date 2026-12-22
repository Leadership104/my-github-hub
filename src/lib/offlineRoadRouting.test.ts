/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { buildRoadGraph, routeOnRoads, type OsmElement } from './offlineRoadRouting';
import { distanceKm } from './offlineMap';
const bounds = { south: 40.70, north: 40.73, west: -74.02, east: -73.98 };
const node = (id: number, lat: number, lon: number, tags = {}): OsmElement => ({ type: 'node', id, lat, lon, tags });
const way = (id: number, nodes: number[], tags = {}): OsmElement => ({ type: 'way', id, nodes, tags: { highway: 'residential', name: `Road ${id}`, ...tags } });
const start = { lat: 40.7128, lng: -74.006 }, end = { lat: 40.7148, lng: -74.004 };
const lRoad = [node(1, start.lat, start.lng), node(2, end.lat, start.lng), node(3, end.lat, end.lng), way(10, [1, 2], { name: 'North Street' }), way(20, [2, 3], { name: 'East Street' })];
const restriction = (value: string, via = 2): OsmElement => ({ type: 'relation', id: 99, tags: { type: 'restriction', restriction: value }, members: [{ type: 'way', role: 'from', ref: 10 }, { type: 'node', role: 'via', ref: via }, { type: 'way', role: 'to', ref: 20 }] });

test('walking and driving follow the L-shaped roads, never a direct diagonal', () => {
  const graph = buildRoadGraph(lRoad, bounds);
  for (const mode of ['walking', 'driving'] as const) {
    const route = routeOnRoads(graph, start, end, mode)!;
    expect(route).not.toBeNull();
    expect(route.coordinates).toContainEqual([start.lng, end.lat]);
    expect(route.km).toBeGreaterThan(distanceKm(start.lat, start.lng, end.lat, end.lng));
    expect(route.steps.map(s => s.instruction)).toEqual(['Head north on North Street', 'Turn right on East Street']);
  }
});
test('walking can use a footpath shortcut but driving stays on streets', () => {
  const graph = buildRoadGraph([...lRoad, way(30, [1, 3], { highway: 'footway' })], bounds);
  expect(routeOnRoads(graph, start, end, 'walking')!.km).toBeLessThan(routeOnRoads(graph, start, end, 'driving')!.km);
  expect(routeOnRoads(graph, start, end, 'driving')!.coordinates).toContainEqual([start.lng, end.lat]);
});
test('driving respects one-way roads, while walking can use the opposite direction', () => {
  const graph = buildRoadGraph([lRoad[0], lRoad[1], way(10, [1, 2], { oneway: 'yes' })], bounds);
  const a = { lat: 40.7131, lng: start.lng }, b = { lat: 40.7145, lng: start.lng };
  expect(routeOnRoads(graph, a, b, 'driving')).not.toBeNull();
  expect(routeOnRoads(graph, b, a, 'driving')).toBeNull();
  expect(routeOnRoads(graph, b, a, 'walking')).not.toBeNull();
});
test('foot-only one-way restriction is respected without affecting driving', () => {
  const graph = buildRoadGraph([lRoad[0], lRoad[1], way(10, [1, 2], { 'oneway:foot': 'yes' })], bounds);
  const a = { lat: 40.7131, lng: start.lng }, b = { lat: 40.7145, lng: start.lng };
  expect(routeOnRoads(graph, b, a, 'walking')).toBeNull();
  expect(routeOnRoads(graph, b, a, 'driving')).not.toBeNull();
});
test('motorways are not offered for walking and footways are not offered for cars', () => {
  const motorway = buildRoadGraph([lRoad[0], lRoad[1], way(10, [1, 2], { highway: 'motorway' })], bounds);
  expect(routeOnRoads(motorway, start, { lat: end.lat, lng: start.lng }, 'walking')).toBeNull();
  expect(routeOnRoads(motorway, start, { lat: end.lat, lng: start.lng }, 'driving')).not.toBeNull();
});
test('private, construction and conditionally restricted streets are not used', () => {
  for (const tags of [{ access: 'private' }, { construction: 'yes' }, { 'access:conditional': 'no @ (Mo-Fr)' }]) {
    const graph = buildRoadGraph([lRoad[0], lRoad[1], way(10, [1, 2], tags)], bounds);
    expect(graph.edges).toHaveLength(0);
  }
});
test('a locked gate breaks the road instead of jumping over it', () => {
  const graph = buildRoadGraph([...lRoad.filter(e => e.id !== 2), node(2, end.lat, start.lng, { barrier: 'gate', locked: 'yes' })], bounds);
  expect(routeOnRoads(graph, start, end)).toBeNull();
});
test('a bollard allows walking but stops cars', () => {
  const graph = buildRoadGraph([...lRoad.filter(e => e.id !== 2), node(2, end.lat, start.lng, { barrier: 'bollard' })], bounds);
  expect(routeOnRoads(graph, start, end, 'walking')).not.toBeNull();
  expect(routeOnRoads(graph, start, end, 'driving')).toBeNull();
});
test('crossing roads with different OSM IDs never acquire a fabricated bridge junction', () => {
  const elements = [node(1,40.712,-74.006),node(2,40.716,-74.006),node(3,40.714,-74.008),node(4,40.714,-74.002),way(10,[1,2]),way(20,[3,4],{bridge:'yes'})];
  expect(routeOnRoads(buildRoadGraph(elements,bounds), {lat:40.7125,lng:-74.006},{lat:40.714,lng:-74.0025})).toBeNull();
});
test('forbidden driving turns are not offered; pedestrians are unaffected', () => {
  const graph = buildRoadGraph([...lRoad, restriction('no_right_turn')], bounds);
  expect(routeOnRoads(graph, start, end, 'driving')).toBeNull();
  expect(routeOnRoads(graph, start, end, 'walking')).not.toBeNull();
});
test('a required turn blocks a different exit and permits the named exit', () => {
  const graph = buildRoadGraph([...lRoad, node(4, 40.7168, -74.006), way(30,[2,4]), restriction('only_right_turn')], bounds);
  expect(routeOnRoads(graph,start,end,'driving')).not.toBeNull();
  expect(routeOnRoads(graph,start,{lat:40.7165,lng:-74.006},'driving')).toBeNull();
});
test('complex via-way restrictions are avoided rather than ignored', () => {
  const r = restriction('no_right_turn'); r.members![1] = {type:'way',role:'via',ref:30};
  const graph = buildRoadGraph([...lRoad,r],bounds);
  expect(graph.edges.some(e=>e.mode==='driving'&&e.way===10)).toBe(false);
  expect(routeOnRoads(graph,start,end,'walking')).not.toBeNull();
});
test('no route is fabricated for a location too far from mapped roads', () => {
  expect(routeOnRoads(buildRoadGraph(lRoad,bounds),start,{lat:40.725,lng:-73.985})).toBeNull();
});
test('road segments outside the download bounds are not used', () => {
  const graph=buildRoadGraph([...lRoad,node(4,40.74,-74.004),way(30,[3,4])],bounds);
  expect(graph.nodes.some(n=>n.id===4)).toBe(false);
  expect(graph.edges.some(e=>e.way===30)).toBe(false);
});
test('GPS updates recalculate the remaining road route', () => {
  const graph = buildRoadGraph(lRoad,bounds);
  const before=routeOnRoads(graph,start,end)!;
  const after=routeOnRoads(graph,{lat:40.7148,lng:-74.005},end)!;
  expect(after.km).toBeLessThan(before.km);
  expect(after.steps[0].instruction).toBe('Head east on East Street');
});
test('snapping in the middle of a long street uses only its actual road segment', () => {
  const graph = buildRoadGraph([lRoad[0],lRoad[1],way(10,[1,2])],bounds);
  const route=routeOnRoads(graph,{lat:40.7132,lng:-74.006},{lat:40.7142,lng:-74.006})!;
  expect(route.coordinates).toEqual([[-74.006,40.7132],[-74.006,40.7142]]);
});
