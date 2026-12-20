/// <reference types="bun" />
import { expect, test } from 'bun:test';
import type { FavoritePlace } from './favorites';
import { offlineSavedPlaces } from './offlineSavedPlaces';

const restaurant: FavoritePlace = { placeId: 'restaurant', name: 'Le Chene', address: 'New York', lat: 40.713, lng: -74.006, typeLabel: 'French restaurant', rating: null, photoUrl: null, mapsUrl: null, website: null, phone: null, savedAt: 1 };

test('offline saved places include restaurants and every other saved category, even in distant areas', () => {
  const museum = { ...restaurant, placeId: 'museum', name: 'Museum', typeLabel: 'Museum', lat: 48.86, lng: 2.34 };
  const pins = offlineSavedPlaces([restaurant, museum], [{ id: 'home', name: 'Home', full_address: 'Albuquerque', country_code: 'US', lat: 35.08, lng: -106.65 }]);
  expect(pins.map(p => p.name)).toEqual(['Le Chene', 'Museum', 'Home']);
  expect(pins[0].category).toBe('French restaurant');
  expect(pins[1].lat).toBe(48.86);
});

test('the same restaurant saved two ways gets one pin, but a different branch is retained', () => {
  const locations = [
    { id: 'same', name: 'le chene', full_address: '', country_code: 'US', lat: restaurant.lat, lng: restaurant.lng },
    { id: 'other', name: 'Le Chene', full_address: '', country_code: 'US', lat: 40.8, lng: -74.006 },
  ];
  expect(offlineSavedPlaces([restaurant], locations).map(p => p.id)).toEqual(['fav-restaurant', 'loc-other']);
});

test('invalid coordinates never create misleading offline pins', () => {
  expect(offlineSavedPlaces([restaurant, { ...restaurant, lat: NaN }, { ...restaurant, lng: 181 }], [])).toHaveLength(1);
});