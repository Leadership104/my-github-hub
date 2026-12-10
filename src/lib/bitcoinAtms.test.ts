/// <reference types="bun" />
import { afterEach, expect, test } from 'bun:test';
import { isBitcoinATM, merchantBitcoinATMs, nearbyBitcoinATMs, parseBitcoinATMs, searchBitcoinATMs } from './bitcoinAtms';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const lat = 38.8048;
const lng = -77.084;
const bitstop = { name: 'Bitstop Bitcoin ATM', lat: 38.8049, lng: -77.0841 };

test('Alexandria Bitcoin ATMs include the nearby Bitstop and exclude machines hundreds of miles away', () => {
  expect(nearbyBitcoinATMs([{ name: 'LibertyX Bitcoin ATM', lat: 41.1, lng: -79.2 }, bitstop], lat, lng).map(atm => atm.name)).toEqual(['Bitstop Bitcoin ATM']);
});

test('Bitcoin-accepting shops are not Bitcoin ATMs', () => {
  expect(isBitcoinATM('Pizza Bass', { amenity: 'restaurant', 'payment:bitcoin': 'yes' })).toBe(false);
  expect(isBitcoinATM('ATM', { amenity: 'atm', 'currency:XBT': 'yes' })).toBe(true);
});

test('nearby Bitcoin ATM results are distance ordered and deduplicated across sources', () => {
  const results = nearbyBitcoinATMs([{ name: 'CoinFlip Bitcoin ATM', lat: 38.82, lng }, { ...bitstop, name: 'Bitstop' }, bitstop], lat, lng);
  expect(results.map(atm => atm.name)).toEqual(['Bitstop', 'CoinFlip Bitcoin ATM']);
  expect(results[0].distance).toBeLessThan(results[1].distance ?? 0);
});

test('invalid coordinates cannot become results and zero coordinates are valid', () => {
  expect(nearbyBitcoinATMs([{ name: 'Bitcoin ATM', lat: NaN, lng }, { name: 'Bitcoin ATM', lat: 95, lng }], lat, lng)).toEqual([]);
  expect(nearbyBitcoinATMs([{ name: 'Bitcoin ATM', lat: 0, lng: 0 }], 0, 0)).toHaveLength(1);
});

test('both proxy response formats preserve the nearby Bitcoin ATM without ordinary cash ATMs', () => {
  for (const response of [[bitstop, { name: 'Cash ATM', lat, lng }], { places: [bitstop, { name: 'Cash ATM', lat, lng }] }]) {
    expect(parseBitcoinATMs(response)).toEqual([bitstop]);
  }
});

test('BTCMap contributes only machines, not ordinary Bitcoin merchants', () => {
  expect(merchantBitcoinATMs([{ ...bitstop, type: 'BTC Merchant', source: 'btcmap' }, { name: 'Cafe', lat, lng, type: 'Café', source: 'btcmap', tags: { 'payment:bitcoin': 'yes' } }])).toEqual([bitstop]);
});

test('a failed supplemental search does not hide nearby results from successful searches', async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    expect(url.searchParams.get('lat')).toBe(String(lat));
    expect(url.searchParams.get('lng')).toBe(String(lng));
    if (url.searchParams.get('mode') === 'search') expect(url.searchParams.get('strict')).toBe('true');
    if (url.searchParams.get('query') === 'crypto ATM') throw new Error('Unavailable');
    return Response.json([bitstop]);
  }) as typeof fetch;
  expect(await searchBitcoinATMs('https://example.com', 'public-key', lat, lng, new AbortController().signal)).toEqual([{ ...bitstop, distance: expect.any(Number) }]);
});