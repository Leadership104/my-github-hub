import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export async function wander<T = any>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke('wander-api', { body: { action, ...body } });
  if (error) throw error;
  return data as T;
}

/** Tiny async-data hook with an in-memory cache keyed by `key`. */
const cache = new Map<string, unknown>();
export function useAsync<T>(key: string | null, fn: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(() => (key ? (cache.get(key) as T | undefined) : undefined));
  const [loading, setLoading] = useState(!!key && !cache.has(key));
  const [error, setError] = useState<Error | null>(null);
  const fnRef = useRef(fn); fnRef.current = fn;
  const run = useCallback(async () => {
    if (!key) return;
    setLoading(true); setError(null);
    try { const v = await fnRef.current(); cache.set(key, v); setData(v); }
    catch (e) { setError(e as Error); }
    finally { setLoading(false); }
  }, [key]);
  useEffect(() => {
    if (!key) { setData(undefined); setLoading(false); return; }
    if (cache.has(key)) { setData(cache.get(key) as T); setLoading(false); return; }
    run();
  }, [key, run]);
  const refetch = useCallback(() => { if (key) cache.delete(key); return run(); }, [key, run]);
  return { data, loading, error, refetch };
}

export type Coords = { lat: number; lng: number };
const FALLBACK: Coords = { lat: 40.7128, lng: -74.006 };
const LOC_KEY = 'kipita-wander-location';
const GEO: PositionOptions = { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 };

export function setManualLocation(loc: Coords | null) {
  if (loc) localStorage.setItem(LOC_KEY, JSON.stringify(loc)); else localStorage.removeItem(LOC_KEY);
  window.dispatchEvent(new Event(LOC_KEY));
}
export function requestExactLocation(): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Your browser doesn't support location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) }),
      (e) => reject(new Error(e.code === 1 ? 'Location access is blocked. Allow location for this site in your browser settings, then try again.' : "Couldn't get your location. Please try again.")),
      GEO,
    );
  });
}
export function useLocation() {
  const [coords, setCoords] = useState<Coords>(FALLBACK);
  useEffect(() => {
    let watch: number | undefined;
    const load = () => {
      if (watch !== undefined) { navigator.geolocation.clearWatch(watch); watch = undefined; }
      const saved = localStorage.getItem(LOC_KEY);
      if (saved) { try { setCoords(JSON.parse(saved)); return; } catch { /* ignore */ } }
      if (!navigator.geolocation) return;
      watch = navigator.geolocation.watchPosition((p) => setCoords({ lat: +p.coords.latitude.toFixed(3), lng: +p.coords.longitude.toFixed(3) }), () => {}, GEO);
    };
    load();
    window.addEventListener(LOC_KEY, load);
    return () => { window.removeEventListener(LOC_KEY, load); if (watch !== undefined) navigator.geolocation.clearWatch(watch); };
  }, []);
  return coords;
}

export type Conditions = {
  address?: string; city?: string; country?: string; countryCode?: string; state?: string; postalCode?: string;
  weather: null | { temp: number; feels: number; text: string; code: number; humidity: number; windKmh: number; pressure?: number; visibilityKm?: number; precip: number; min?: number; max?: number; summary?: string; sunrise?: string; sunset?: string };
  airQuality: null | { aqi: number; category: string };
  forecast: { date: string; high: number; low: number; text: string; code: number }[];
};

/** Address lookup runs in the browser (OpenStreetMap blocks server IPs); weather comes from the backend. */
async function reverse(c: Coords) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=en&lat=${c.lat}&lon=${c.lng}`);
    const j = await r.json();
    const a = j?.address ?? {};
    const cc = a.country_code?.toUpperCase();
    return { address: j?.display_name as string | undefined, city: a.city ?? a.town ?? a.village ?? a.county, country: a.country, countryCode: cc, state: cc === 'US' ? (a['ISO3166-2-lvl4'] as string | undefined)?.split('-')[1] : a.state, postalCode: a.postcode };
  } catch { return {}; }
}
export function useConditions() {
  const coords = useLocation();
  const key = `cond:${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;
  const q = useAsync<Conditions>(key, async () => {
    const [server, geo] = await Promise.all([wander<Conditions>('conditions', coords).catch(() => null), reverse(coords)]);
    const base: Conditions = server ?? { weather: null, airQuality: null, forecast: [] };
    const pick = Object.fromEntries(Object.entries(geo).filter(([, v]) => v));
    return { ...base, ...pick };
  });
  return { coords, ...q };
}

export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number; label: string } | null> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=en&q=${encodeURIComponent(address)}`);
  const j = await r.json();
  return j?.[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon), label: j[0].display_name } : null;
}

export const weatherEmoji = (code?: number) =>
  code == null ? '' : code === 0 ? '☀️' : code <= 2 ? '🌤️' : code === 3 ? '☁️' : code <= 48 ? '🌫️' : code <= 67 || (code >= 80 && code <= 82) ? '🌧️' : code <= 77 || code === 85 || code === 86 ? '❄️' : '⛈️';
