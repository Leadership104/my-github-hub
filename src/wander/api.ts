import { useCallback, useEffect, useRef, useState } from 'react';
import { useSharedApp } from '@/lib/sharedApp';
import { preciseReverseGeocode } from '@/hooks';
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
  const activeKey = useRef(key); activeKey.current = key;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const run = useCallback(async () => {
    if (!key) return;
    setLoading(true); setError(null);
    try { const v = await fnRef.current(); cache.set(key, v); if (mounted.current && activeKey.current === key) setData(v); }
    catch (e) { if (mounted.current && activeKey.current === key) setError(e as Error); }
    finally { if (mounted.current && activeKey.current === key) setLoading(false); }
  }, [key]);
  useEffect(() => {
    if (!key) { setData(undefined); setLoading(false); return; }
    if (cache.has(key)) { setData(cache.get(key) as T); setLoading(false); return; }
    setData(undefined); run();
  }, [key, run]);
  const refetch = useCallback(() => { if (key) cache.delete(key); return run(); }, [key, run]);
  return { data, loading, error, refetch };
}

export type Coords = { lat: number; lng: number };
export function requestExactLocation(): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not supported.'));
    navigator.geolocation.getCurrentPosition(p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => reject(new Error('Please allow location access, or search for an address.')), { enableHighAccuracy: true, timeout: 15000 });
  });
}
export function useLocation() { return useSharedApp().location; }

export type Conditions = {
  address?: string; city?: string; country?: string; countryCode?: string; state?: string; postalCode?: string;
  weather: null | { temp: number; feels: number; text: string; code: number; humidity: number; windKmh: number; pressure?: number; visibilityKm?: number; precip: number; min?: number; max?: number; summary?: string; sunrise?: string; sunset?: string };
  airQuality: null | { aqi: number; category: string };
  forecast: { date: string; high: number; low: number; text: string; code: number }[];
};

export function useConditions() {
  const { location } = useSharedApp();
  const { lat, lng } = location;
  const q = useAsync<Conditions>(lat || lng ? `cond:${lat.toFixed(4)},${lng.toFixed(4)}` : null, () => wander<Conditions>('conditions', { lat, lng }));
  const data = q.data ? { ...q.data, address: location.fullAddress || location.name, city: location.name.split(',')[0], countryCode: location.countryCode } : undefined;
  return { coords: location, ...q, data };
}
export async function resolveLocation(coords: Coords) {
  return { ...coords, ...await preciseReverseGeocode(coords.lat, coords.lng) };
}

export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number; label: string } | null> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=en&q=${encodeURIComponent(address)}`);
  const j = await r.json();
  return j?.[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon), label: j[0].display_name } : null;
}

export const weatherEmoji = (code?: number) =>
  code == null ? '' : code === 0 ? '☀️' : code <= 2 ? '🌤️' : code === 3 ? '☁️' : code <= 48 ? '🌫️' : code <= 67 || (code >= 80 && code <= 82) ? '🌧️' : code <= 77 || code === 85 || code === 86 ? '❄️' : '⛈️';

export function clearAccountCache() { cache.clear(); }
