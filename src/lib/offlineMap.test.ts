/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { KM_PER_MILE, buildOfflineStyle, compassLabel, bearingDegrees, regionCovers, tilesForRegion, tilesToDelete, parseOfflineMapOrigin } from './offlineMap';

const alexandria = { lat: 38.8048, lng: -77.0469, radiusKm: 10 * KM_PER_MILE };
const bali = { lat: -8.65, lng: 115.13, radiusKm: 10 * KM_PER_MILE };

test('a downloaded area includes the street-level tile of a saved place inside it', () => {
  const keys = new Set(tilesForRegion(alexandria));
  expect(keys.has('0/0/0')).toBe(true);
  // Old Town Alexandria, VA at zoom 14
  expect(keys.has('14/4685/6273')).toBe(true);
  expect(regionCovers(alexandria, 38.8049, -77.0841)).toBe(true);
  expect(regionCovers(alexandria, -8.65, 115.13)).toBe(false);
});

test('deleting one area keeps every tile another downloaded area still needs', () => {
  const overlap = { ...alexandria, lat: alexandria.lat + 0.05 };
  const kept = new Set(tilesForRegion(overlap));
  const removed = tilesToDelete(alexandria, [overlap, bali]);
  expect(removed.length).toBeGreaterThan(0);
  expect(removed.some(k => kept.has(k))).toBe(false);
  expect(tilesToDelete(alexandria, []).length).toBe(tilesForRegion(alexandria).length);
});

test('the offline map never points at the internet', () => {
  const style = buildOfflineStyle({
    sources: { openmaptiles: { type: 'vector', url: 'https://tiles.example/planet' }, shaded: { type: 'raster', tiles: ['https://tiles.example/{z}/{x}/{y}.png'] } },
    layers: [{ id: 'bg', type: 'background' }, { id: 'roads', source: 'openmaptiles' }, { id: 'relief', source: 'shaded' }],
    sprite: 'https://tiles.example/sprites/a', glyphs: 'https://tiles.example/fonts/{fontstack}/{range}.pbf',
  });
  expect(JSON.stringify(style)).not.toContain('https://');
  expect(style.layers.map(l => l.id)).toEqual(['bg', 'roads']);
});

test('direction to a saved place reads as a compass point', () => {
  expect(compassLabel(bearingDegrees(38.8, -77.05, 38.9, -77.05))).toBe('north');
  expect(compassLabel(bearingDegrees(38.8, -77.05, 38.8, -77.2))).toBe('west');
});

import { mergeOsmElements, roadChunks, regionBounds as boundsFor } from './offlineMap';
test('street downloads are split into small pieces that cover the whole area exactly', () => {
  const b = boundsFor({ lat: 38.628, lng: -76.973, radiusKm: 16.09 });
  const chunks = roadChunks(b);
  expect(chunks.length).toBeGreaterThan(4);
  expect(Math.min(...chunks.map(c => c.south))).toBeCloseTo(b.south, 9);
  expect(Math.max(...chunks.map(c => c.north))).toBeCloseTo(b.north, 9);
  expect(Math.min(...chunks.map(c => c.west))).toBeCloseTo(b.west, 9);
  expect(Math.max(...chunks.map(c => c.east))).toBeCloseTo(b.east, 9);
  for (const c of chunks) expect((c.north - c.south) * 110.574).toBeLessThanOrEqual(8.001);
  expect(roadChunks(boundsFor({ lat: 38.628, lng: -76.973, radiusKm: 3.2 }))).toHaveLength(1);
});
test('joined street pieces keep one copy of each element and never drop a gate tag', () => {
  const merged = mergeOsmElements([
    [{ type: 'node', id: 1, lat: 1, lon: 1 }, { type: 'way', id: 1, nodes: [1, 2], tags: { highway: 'residential' } }],
    [{ type: 'node', id: 1, lat: 1, lon: 1, tags: { barrier: 'gate' } }, { type: 'way', id: 1, nodes: [1, 2], tags: { highway: 'residential' } }],
  ]);
  expect(merged).toHaveLength(2);
  expect(merged.find(e => e.type === 'node')?.tags).toEqual({ barrier: 'gate' });
});

test('a reload reopens Offline maps on the saved area, and ignores a broken saved area', () => {
  expect(parseOfflineMapOrigin(JSON.stringify({ lat: 38.6246, lng: -76.9391, locationName: 'Waldorf' }))).toEqual({ lat: 38.6246, lng: -76.9391, locationName: 'Waldorf' });
  expect(parseOfflineMapOrigin(JSON.stringify({ lat: 38.6, lng: -76.9 }))?.locationName).toBe('Selected area');
  expect(parseOfflineMapOrigin(null)).toBeNull();
  expect(parseOfflineMapOrigin('not json')).toBeNull();
  expect(parseOfflineMapOrigin(JSON.stringify({ lat: 'x', lng: 2 }))).toBeNull();
  expect(parseOfflineMapOrigin(JSON.stringify({ lat: 120, lng: 2 }))).toBeNull();
});
