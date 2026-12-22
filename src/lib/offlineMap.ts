import { buildRoadGraph, type RoadGraph, type OsmElement } from './offlineRoadRouting';
/**
 * Offline maps: a downloaded area is a set of map tiles kept on the device, so the map
 * still draws with no service. Tiles are keyed "z/x/y" and shared between areas.
 */
export const MAX_TILE_ZOOM = 14;
export const KM_PER_MILE = 1.609344;
const REGIONS_KEY = 'kip_offline_regions_v1';
const REGIONS_EVENT = 'kip:offline-regions-changed';
const DB_NAME = 'kipita-offline-map';
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
export const OFFLINE_PROTOCOL = 'kipoffline';
/** Letter ranges kept for place and street names (Latin, Greek, Cyrillic, Vietnamese, punctuation). */
const GLYPH_RANGES = ['0-255', '256-511', '512-767', '768-1023', '1024-1279', '7680-7935', '8192-8447'];

export interface OfflineRegion {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusKm: number;
  tileCount: number;
  bytes: number;
  savedAt: number;
  roadsVersion?: number;
}
export type RegionArea = Pick<OfflineRegion, 'lat' | 'lng' | 'radiusKm'>;
export interface DownloadProgress { done: number; total: number }

/* ── Geometry ── */
const clampLat = (lat: number) => Math.max(-85.0511, Math.min(85.0511, lat));
export function lngToTileX(lng: number, z: number): number {
  const n = 2 ** z;
  return Math.max(0, Math.min(n - 1, Math.floor(((lng + 180) / 360) * n)));
}
export function latToTileY(lat: number, z: number): number {
  const n = 2 ** z;
  const rad = (clampLat(lat) * Math.PI) / 180;
  return Math.max(0, Math.min(n - 1, Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)));
}
export function regionBounds({ lat, lng, radiusKm }: RegionArea) {
  const dLat = radiusKm / 110.574;
  const dLng = radiusKm / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return {
    west: Math.max(-180, lng - dLng), east: Math.min(180, lng + dLng),
    south: clampLat(lat - dLat), north: clampLat(lat + dLat),
  };
}
/** Every tile, from the world view down to street level, needed to draw the area. */
export function tilesForRegion(area: RegionArea, maxZoom = MAX_TILE_ZOOM): string[] {
  const b = regionBounds(area);
  const keys: string[] = [];
  for (let z = 0; z <= maxZoom; z++) {
    const x0 = lngToTileX(b.west, z), x1 = lngToTileX(b.east, z);
    const y0 = latToTileY(b.north, z), y1 = latToTileY(b.south, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) keys.push(`${z}/${x}/${y}`);
  }
  return keys;
}
/** Tiles that can be removed with an area: those no other downloaded area still needs. */
export function tilesToDelete(removed: RegionArea, remaining: RegionArea[]): string[] {
  const keep = new Set<string>();
  remaining.forEach(r => tilesForRegion(r).forEach(k => keep.add(k)));
  return tilesForRegion(removed).filter(k => !keep.has(k));
}
export function regionCovers(region: RegionArea, lat: number, lng: number): boolean {
  const b = regionBounds(region);
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat), dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function bearingDegrees(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(bLng - aLng)) * Math.cos(toRad(bLat));
  const x = Math.cos(toRad(aLat)) * Math.sin(toRad(bLat)) - Math.sin(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.cos(toRad(bLng - aLng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compassLabel = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
export function formatDistance(km: number): string {
  const miles = km / KM_PER_MILE;
  if (miles < 0.1) return `${Math.max(1, Math.round(miles * 5280 / 10) * 10)} ft`;
  return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
}
export function formatBytes(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/* ── Where Offline maps was last opened from, so a reload keeps the same area ── */
const ORIGIN_KEY = 'kip_offline_map_origin';
export const OFFLINE_MAP_PARAM = 'offline-map';
export interface OfflineMapOrigin { lat: number; lng: number; locationName: string }
export function parseOfflineMapOrigin(raw: string | null): OfflineMapOrigin | null {
  try {
    const o = JSON.parse(raw || 'null');
    if (!o || typeof o.lat !== 'number' || typeof o.lng !== 'number' || !Number.isFinite(o.lat) || !Number.isFinite(o.lng)) return null;
    if (Math.abs(o.lat) > 90 || Math.abs(o.lng) > 180) return null;
    return { lat: o.lat, lng: o.lng, locationName: typeof o.locationName === 'string' && o.locationName.trim() ? o.locationName : 'Selected area' };
  } catch { return null; }
}
export function saveOfflineMapOrigin(origin: OfflineMapOrigin) {
  try { localStorage.setItem(ORIGIN_KEY, JSON.stringify(origin)); } catch { /* storage unavailable */ }
}
export function readOfflineMapOrigin(): OfflineMapOrigin | null {
  try { return parseOfflineMapOrigin(localStorage.getItem(ORIGIN_KEY)); } catch { return null; }
}
/** Removes the Offline maps marker from the address bar without reloading the page. */
export function clearOfflineMapUrl() {
  const url = new URL(location.href); url.searchParams.delete(OFFLINE_MAP_PARAM); history.replaceState(null, '', url);
}

/* ── Downloaded areas list ── */
export function getRegions(): OfflineRegion[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(REGIONS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function saveRegions(list: OfflineRegion[]) {
  localStorage.setItem(REGIONS_KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(REGIONS_EVENT));
}
export function onRegionsChanged(listener: () => void): () => void {
  window.addEventListener(REGIONS_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => { window.removeEventListener(REGIONS_EVENT, listener); window.removeEventListener('storage', listener); };
}

/* ── Device storage ── */
type StoreName = 'tiles' | 'assets';
let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('tiles')) req.result.createObjectStore('tiles');
        if (!req.result.objectStoreNames.contains('assets')) req.result.createObjectStore('assets');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error); };
    });
  }
  return dbPromise;
}
async function idbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}
async function idbPutMany(store: StoreName, entries: [string, unknown][]): Promise<void> {
  if (!entries.length) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    entries.forEach(([k, v]) => tx.objectStore(store).put(v, k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
async function idbDeleteMany(store: StoreName, keys: string[]): Promise<void> {
  if (!keys.length) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    keys.forEach(k => tx.objectStore(store).delete(k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbKeys(store: StoreName): Promise<Set<string>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).getAllKeys();
    req.onsuccess = () => resolve(new Set(req.result.map(String)));
    req.onerror = () => reject(req.error);
  });
}

/* ── Map style ── */
type StyleJson = { sources: Record<string, any>; layers: any[]; sprite?: string; glyphs?: string; [k: string]: any };
/** Rewrites the online style so every tile, label font and icon is read from the device. */
export function buildOfflineStyle(style: StyleJson, attribution?: string): StyleJson {
  return {
    ...style,
    sources: {
      openmaptiles: {
        type: 'vector', tiles: [`${OFFLINE_PROTOCOL}://tile/{z}/{x}/{y}`], minzoom: 0, maxzoom: MAX_TILE_ZOOM,
        ...(attribution ? { attribution } : {}),
      },
    },
    layers: style.layers.filter(l => !l.source || l.source === 'openmaptiles'),
    sprite: `${OFFLINE_PROTOCOL}://sprite/ofm`,
    glyphs: `${OFFLINE_PROTOCOL}://glyphs/{fontstack}/{range}.pbf`,
  };
}
export function styleFontStacks(style: StyleJson): string[] {
  const stacks = new Set<string>();
  const walk = (v: unknown) => {
    if (!Array.isArray(v)) return;
    if (v.length && v.every(x => typeof x === 'string')) { if (v[0] !== 'literal') stacks.add(v.join(',')); return; }
    v.forEach(walk);
  };
  style.layers.forEach(l => walk(l.layout?.['text-font']));
  return [...stacks];
}
export async function getOfflineStyle(): Promise<StyleJson | null> {
  try { return (await idbGet<StyleJson>('assets', 'style')) ?? null; } catch { return null; }
}

/** What the map asks the device for: a tile, a label font range or the icon sheet. */
export async function readOfflineResource(url: string, wantsJson: boolean): Promise<{ data: unknown }> {
  const path = decodeURIComponent(url.slice(`${OFFLINE_PROTOCOL}://`.length));
  if (path.startsWith('tile/')) {
    return { data: (await idbGet<ArrayBuffer>('tiles', path.slice(5))) ?? new ArrayBuffer(0) };
  }
  if (path.startsWith('glyphs/')) {
    return { data: (await idbGet<ArrayBuffer>('assets', path.replace(/\.pbf$/, ''))) ?? new ArrayBuffer(0) };
  }
  const asset = await idbGet<ArrayBuffer | string>('assets', path);
  if (asset === undefined) throw new Error(`Offline map file missing: ${path}`);
  return { data: wantsJson && typeof asset === 'string' ? JSON.parse(asset) : asset };
}

/* ── Download ── */
async function fetchBuffer(url: string, signal?: AbortSignal, allowMissing = false): Promise<ArrayBuffer> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal });
      if (allowMissing && (res.status === 404 || res.status === 204)) return new ArrayBuffer(0); // no map data here (open sea)
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.arrayBuffer();
    } catch (e) {
      if (signal?.aborted) throw e;
      lastError = e;
    }
  }
  throw lastError;
}
async function runPool<T>(items: T[], size: number, worker: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let failed = false;
  const outcomes = await Promise.allSettled(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (!failed && next < items.length) {
      try { await worker(items[next++]); } catch (e) { failed = true; throw e; }
    }
  }));
  const failure = outcomes.find(o => o.status === 'rejected');
  if (failure?.status === 'rejected') throw failure.reason;
}

export async function downloadRegion(
  area: RegionArea & { name: string },
  onProgress: (p: DownloadProgress) => void,
  signal?: AbortSignal,
): Promise<OfflineRegion> {
  try { await navigator.storage?.persist?.(); } catch { /* best effort */ }

  // 1. Style, label fonts and icons (shared by every area).
  const styleResponse = await fetch(STYLE_URL, { signal });
  if (!styleResponse.ok) throw new Error('Map style unavailable');
  const style: StyleJson = await styleResponse.json();
  const source = style.sources?.openmaptiles;
  const tileJson = source?.url ? await (await fetch(source.url, { signal })).json() : source;
  const template: string | undefined = tileJson?.tiles?.[0];
  if (!template || !style.sprite || !style.glyphs) throw new Error('Map source unavailable');

  const haveAssets = await idbKeys('assets');
  const assetJobs: { key: string; url: string; text?: boolean }[] = [
    { key: 'sprite/ofm.json', url: `${style.sprite}.json`, text: true },
    { key: 'sprite/ofm.png', url: `${style.sprite}.png` },
    { key: 'sprite/ofm@2x.json', url: `${style.sprite}@2x.json`, text: true },
    { key: 'sprite/ofm@2x.png', url: `${style.sprite}@2x.png` },
  ];
  for (const stack of styleFontStacks(style)) {
    for (const range of GLYPH_RANGES) {
      assetJobs.push({
        key: `glyphs/${stack}/${range}`,
        url: style.glyphs.replace('{fontstack}', encodeURIComponent(stack)).replace('{range}', range),
      });
    }
  }
  const keys = tilesForRegion(area);
  const haveTiles = await idbKeys('tiles');
  const missingTiles = keys.filter(k => !haveTiles.has(k));
  const missingAssets = assetJobs.filter(j => !haveAssets.has(j.key));
  const total = missingTiles.length + missingAssets.length + 1;
  let done = 0;
  onProgress({ done, total });

  await runPool(missingAssets, 4, async (job) => {
    const buf = await fetchBuffer(job.url, signal, job.key.startsWith('glyphs/'));
    await idbPutMany('assets', [[job.key, job.text ? new TextDecoder().decode(buf) : buf]]);
    onProgress({ done: ++done, total });
  });
  await idbPutMany('assets', [['style', buildOfflineStyle(style, tileJson.attribution)]]);

  // 2. Map tiles, saved in small batches so an interrupted download resumes where it stopped.
  let bytes = 0;
  let pending: [string, ArrayBuffer][] = [];
  const flush = async () => { const batch = pending; pending = []; await idbPutMany('tiles', batch); };
  await runPool(missingTiles, 6, async (key) => {
    const [z, x, y] = key.split('/');
    const buf = await fetchBuffer(template.replace('{z}', z).replace('{x}', x).replace('{y}', y), signal, true);
    bytes += buf.byteLength;
    pending.push([key, buf]);
    if (pending.length >= 24) await flush();
    onProgress({ done: ++done, total });
  });
  await flush();

  if (signal?.aborted) throw new DOMException('Download cancelled', 'AbortError');
  // Include reused tiles in the area's size, not just the bytes fetched this time.
  bytes = 0;
  await runPool(keys, 12, async key => { bytes += (await idbGet<ArrayBuffer>('tiles', key))?.byteLength || 0; });

  const graph = await fetchRoadGraph(area, signal);
  if (signal?.aborted) throw new DOMException('Download cancelled', 'AbortError');
  const id = `r-${Date.now()}`;
  await idbPutMany('assets', [[`roads/${id}`, graph]]);
  onProgress({ done: ++done, total });

  const region: OfflineRegion = {
    id, roadsVersion: 1, name: area.name, lat: area.lat, lng: area.lng, radiusKm: area.radiusKm,
    tileCount: keys.length, bytes: bytes + new TextEncoder().encode(JSON.stringify(graph)).byteLength, savedAt: Date.now(),
  };
  saveRegions([region, ...getRegions()]);
  return region;
}

export async function deleteRegion(id: string): Promise<void> {
  const all = getRegions();
  const target = all.find(r => r.id === id);
  if (!target) return;
  const remaining = all.filter(r => r.id !== id);
  await idbDeleteMany('tiles', tilesToDelete(target, remaining));
  await idbDeleteMany('assets', [`roads/${id}`]);
  saveRegions(remaining);
}

/** Road topology is downloaded separately: display tiles are not a navigation graph. */
const ROAD_CHUNK_KM = 8;
const ROAD_SERVICES = [
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
type Bounds = ReturnType<typeof regionBounds>;

/** Splits an area into small boxes so each street request stays quick enough for busy public servers. */
export function roadChunks(b: Bounds, chunkKm = ROAD_CHUNK_KM): Bounds[] {
  const midLat = (b.south + b.north) / 2;
  const rows = Math.max(1, Math.ceil(((b.north - b.south) * 110.574) / chunkKm));
  const cols = Math.max(1, Math.ceil(((b.east - b.west) * 111.32 * Math.max(0.05, Math.cos((midLat * Math.PI) / 180))) / chunkKm));
  const dLat = (b.north - b.south) / rows, dLng = (b.east - b.west) / cols;
  const out: Bounds[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    out.push({ ...b, south: b.south + r * dLat, north: b.south + (r + 1) * dLat, west: b.west + c * dLng, east: b.west + (c + 1) * dLng });
  }
  return out;
}

/** Joins street pieces, keeping one copy of each element and never losing its tags (gates, one-way, access). */
export function mergeOsmElements(parts: OsmElement[][]): OsmElement[] {
  const seen = new Map<string, OsmElement>();
  for (const part of parts) for (const e of part) {
    const key = `${e.type}/${e.id}`, old = seen.get(key);
    if (!old || (!old.tags && e.tags)) seen.set(key, e);
  }
  return [...seen.values()];
}

let lastGoodService = 0; // Start each piece with the service that last answered.
async function fetchRoadChunk(b: Bounds, signal?: AbortSignal): Promise<OsmElement[]> {
  const box = `${b.south},${b.west},${b.north},${b.east}`;
  // Streets and turn rules with full details; points only need positions, except barriers such as gates.
  const query = `[out:json][timeout:60];way["highway"](${box})->.r;rel(bw.r)["type"="restriction"]->.x;(.r;way(r.x);)->.w;(.w;.x;);out body qt;node(w.w)->.n;.n out skel qt;node.n["barrier"];out body qt;`;
  // Public street services are often busy, so each piece tries every service, then waits and tries again.
  // Only the area bounds are requested, not saved-place names or account data.
  for (let attempt = 0; attempt < ROAD_SERVICES.length * 2; attempt++) {
    if (signal?.aborted) throw new DOMException('Download cancelled', 'AbortError');
    if (attempt === ROAD_SERVICES.length) await new Promise(resolve => setTimeout(resolve, 4000));
    const index = (lastGoodService + attempt) % ROAD_SERVICES.length, endpoint = ROAD_SERVICES[index];
    try {
      const response = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
        signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(45000)]),
      });
      if (!response.ok) continue;
      const result = await response.json();
      if (!result.remark && Array.isArray(result.elements)) { lastGoodService = index; return result.elements; }
    } catch (e) { if (signal?.aborted) throw e; }
  }
  throw new Error('Street service is temporarily unavailable. Your existing maps are unchanged; retry later while connected.');
}

export async function fetchRoadGraph(area: RegionArea, signal?: AbortSignal): Promise<RoadGraph> {
  const b = regionBounds(area);
  const chunks = roadChunks(b);
  const parts: OsmElement[][] = new Array(chunks.length);
  await runPool(chunks.map((_, i) => i), 2, async (i) => {
    parts[i] = await fetchRoadChunk(chunks[i], signal);
  });
  const elements = mergeOsmElements(parts);
  if (elements.length > 600000) throw new Error('Too many streets. Choose a smaller area.');
  const graph = buildRoadGraph(elements, b);
  if (!graph.edges.length) throw new Error('No mapped roads in this area. Choose another area.');
  return graph;
}
export async function getRoadGraph(id: string): Promise<RoadGraph | null> {
  const graph = await idbGet<RoadGraph>('assets', `roads/${id}`);
  return graph?.version === 1 && Array.isArray(graph.restrictions) ? graph : null;
}
/** Adds streets to older downloads without removing their existing map tiles. */
export async function upgradeRegionRoads(id: string, signal?: AbortSignal): Promise<void> {
  const area = getRegions().find(r => r.id === id);
  if (!area) throw new Error('Downloaded area not found.');
  const graph = await fetchRoadGraph(area, signal);
  if (signal?.aborted) throw new DOMException('Download cancelled', 'AbortError');
  await idbPutMany('assets', [[`roads/${id}`, graph]]);
  saveRegions(getRegions().map(r => r.id === id ? { ...r, roadsVersion: 1 } : r));
}
