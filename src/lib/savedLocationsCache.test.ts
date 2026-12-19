/// <reference types="bun" />
import { afterEach, expect, test } from 'bun:test';
import { cacheSavedLocations, clearSavedLocationsCache, readCachedSavedLocations } from './savedLocationsCache';
const original = globalThis.localStorage;
afterEach(() => { globalThis.localStorage = original; });
function setup() {
  const data = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k,v); }, removeItem: (k: string) => { data.delete(k); } } as Storage;
}
const location = { id:'loc1', name:'Home', full_address:'New York', country_code:'US',lat:40.7128,lng:-74.006 };
test('saved locations are available offline only for the account that saved them', () => {
  setup(); cacheSavedLocations('first-account', [location]);
  expect(readCachedSavedLocations('first-account')).toEqual([location]);
  expect(readCachedSavedLocations('second-account')).toEqual([]);
});
test('switching accounts and signing out clears the previous private device copy', () => {
  setup(); cacheSavedLocations('first-account',[location]); cacheSavedLocations('second-account',[{...location,name:'Office'}]);
  expect(readCachedSavedLocations('first-account')).toEqual([]);
  clearSavedLocationsCache();
  expect(readCachedSavedLocations('second-account')).toEqual([]);
});
