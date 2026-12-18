/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { KM_PER_MILE, buildOfflineStyle, compassLabel, bearingDegrees, regionCovers, tilesForRegion, tilesToDelete } from './offlineMap';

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
