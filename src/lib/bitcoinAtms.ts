import type { BTCMerchant } from '../types';

export const BITCOIN_ATM_RADIUS_KM = 32.18688;

export interface BitcoinATM {
  lat: number;
  lng: number;
  name: string;
  address?: string;
  distance?: number;
}

export function validCoordinates(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

export function distanceKm(lat: number, lng: number, otherLat: number, otherLng: number): number {
  const radians = Math.PI / 180;
  const a = Math.sin((otherLat - lat) * radians / 2) ** 2
    + Math.cos(lat * radians) * Math.cos(otherLat * radians) * Math.sin((otherLng - lng) * radians / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function isBitcoinATM(name: string, tags: Record<string, string> = {}): boolean {
  const machineName = /\b(?:bitcoin|btc|crypto(?:currency)?)\b.*\b(?:atm|kiosk)\b|\b(?:atm|kiosk)\b.*\b(?:bitcoin|btc|crypto(?:currency)?)\b/i.test(name)
    || /\b(?:bitstop|bitcoin depot|coinflip|coinhub|rockitcoin)\b/i.test(name);
  const taggedMachine = tags.amenity === 'atm' && ['currency:XBT', 'currency:BTC', 'payment:bitcoin', 'payment:bitcoin_lightning'].some(key => tags[key] === 'yes');
  return machineName || taggedMachine;
}

export function nearbyBitcoinATMs(candidates: BitcoinATM[], lat: number, lng: number): BitcoinATM[] {
  if (!validCoordinates(lat, lng)) return [];
  const results = candidates
    .filter(atm => validCoordinates(atm.lat, atm.lng))
    .map(atm => ({ ...atm, distance: distanceKm(lat, lng, atm.lat, atm.lng) }))
    .filter(atm => atm.distance <= BITCOIN_ATM_RADIUS_KM)
    .sort((a, b) => a.distance - b.distance);
  return results.filter((atm, index) => !results.slice(0, index).some(other => distanceKm(atm.lat, atm.lng, other.lat, other.lng) < 0.05)).slice(0, 50);
}

export function merchantBitcoinATMs(merchants: BTCMerchant[]): BitcoinATM[] {
  return merchants.filter(m => isBitcoinATM(m.name, m.tags)).map(m => ({ lat: m.lat, lng: m.lng, name: m.name }));
}

export function parseBitcoinATMs(payload: unknown): BitcoinATM[] {
  const response = payload as { places?: unknown[]; results?: unknown[] } | null;
  const places = Array.isArray(payload) ? payload : response?.places ?? response?.results ?? [];
  return places.flatMap(value => {
    if (!value || typeof value !== 'object') return [];
    const place = value as { name?: string; displayName?: { text?: string }; lat?: number; lng?: number; location?: { latitude?: number; longitude?: number }; address?: string; formattedAddress?: string };
    const name = place.name ?? place.displayName?.text ?? '';
    const lat = place.lat ?? place.location?.latitude;
    const lng = place.lng ?? place.location?.longitude;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !isBitcoinATM(name)) return [];
    return [{ name, lat, lng, address: place.address ?? place.formattedAddress }];
  });
}

export async function searchBitcoinATMs(base: string, publishableKey: string, lat: number, lng: number, signal: AbortSignal): Promise<BitcoinATM[]> {
  const searches = [
    { mode: 'nearby', type: 'atm', radius: '5000' },
    { mode: 'search', query: 'Bitcoin ATM', radius: '5000', strict: 'true' },
    { mode: 'search', query: 'crypto ATM', radius: '5000', strict: 'true' },
    ...['Bitcoin ATM', 'crypto ATM', 'Bitstop Bitcoin ATM', 'CoinFlip Bitcoin ATM'].map(query => ({ mode: 'search', query, radius: String(BITCOIN_ATM_RADIUS_KM * 1000), strict: 'true' })),
  ];
  const batches = await Promise.allSettled(searches.map(async search => {
    const params = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    for (const [key, value] of Object.entries(search)) {
      if (value !== undefined) params.set(key, value);
    }
    const response = await fetch(`${base.replace(/\/$/, '')}/functions/v1/places-proxy?${params}`, { headers: { apikey: publishableKey }, signal });
    if (!response.ok) throw new Error('Bitcoin ATM search unavailable');
    return parseBitcoinATMs(await response.json());
  }));
  const completed = batches.filter((batch): batch is PromiseFulfilledResult<BitcoinATM[]> => batch.status === 'fulfilled');
  if (!completed.length) throw new Error('Bitcoin ATM search unavailable');
  return nearbyBitcoinATMs(completed.flatMap(batch => batch.value), lat, lng);
}