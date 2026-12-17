/** Device copy of an account's saved locations, so they still show on the offline map with no service. */
export interface SavedLocation {
  id: string;
  name: string;
  full_address: string | null;
  country_code: string | null;
  lat: number;
  lng: number;
}
const OWNER_KEY = 'kip_saved_locations_owner';
const dataKey = (userId: string) => `kip_saved_locations_${userId}`;

export function cacheSavedLocations(userId: string, list: SavedLocation[]) {
  try {
    const previous = localStorage.getItem(OWNER_KEY);
    if (previous && previous !== userId) localStorage.removeItem(dataKey(previous));
    localStorage.setItem(OWNER_KEY, userId);
    localStorage.setItem(dataKey(userId), JSON.stringify(list));
  } catch { /* storage full or blocked */ }
}
export function readCachedSavedLocations(userId: string): SavedLocation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(dataKey(userId)) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
/** The account whose copy is on this device; used only when the session cannot be checked offline. */
export function cachedSavedLocationsOwner(): string | null {
  try { return localStorage.getItem(OWNER_KEY); } catch { return null; }
}
/** Signing out removes the device copy so the next person cannot see it. */
export function clearSavedLocationsCache() {
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner) localStorage.removeItem(dataKey(owner));
    localStorage.removeItem(OWNER_KEY);
  } catch { /* ignore */ }
}
