import type { FavoritePlace } from './favorites';
import type { SavedLocation } from './savedLocationsCache';
import { distanceKm } from './offlineMap';

export interface OfflineSavedPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  category: string;
}

/** All saved categories are kept, independently of internet access or the current map area. */
export function offlineSavedPlaces(favorites: FavoritePlace[], locations: SavedLocation[]): OfflineSavedPlace[] {
  const valid = (p: { lat: number; lng: number }) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
  const pins = favorites.filter(valid).map(f => ({ id: `fav-${f.placeId}`, name: f.name, address: f.address, lat: f.lat, lng: f.lng, category: f.typeLabel || 'Saved place' }));
  for (const s of locations.filter(valid)) {
    if (!pins.some(p => p.name.trim().toLowerCase() === s.name.trim().toLowerCase() && distanceKm(p.lat, p.lng, s.lat, s.lng) < 0.05)) {
      pins.push({ id: `loc-${s.id}`, name: s.name, address: s.full_address || '', lat: s.lat, lng: s.lng, category: 'Saved location' });
    }
  }
  return pins;
}