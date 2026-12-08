import { useCallback, useEffect, useState } from 'react';

export type TemperatureUnit = 'C' | 'F';

const STORAGE_KEY = 'kipita-temperature-unit';
const UNIT_EVENT = 'kipita-temperature-unit-changed';

export function getTemperatureUnit(): TemperatureUnit {
  if (typeof window === 'undefined') return 'F';
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'C' ? 'C' : 'F';
  } catch {
    return 'F';
  }
}

export function setTemperatureUnit(unit: TemperatureUnit) {
  try { window.localStorage.setItem(STORAGE_KEY, unit); } catch { /* keep the in-memory preference */ }
  window.dispatchEvent(new Event(UNIT_EVENT));
}

export function formatTemperature(celsius: number | undefined, unit: TemperatureUnit): string {
  if (celsius == null || !Number.isFinite(celsius)) return '—';
  const value = unit === 'C' ? celsius : celsius * 9 / 5 + 32;
  return `${Math.round(value)}°${unit}`;
}

/** Device preference shared by both app interfaces and synchronized across open tabs. */
export function useTemperatureUnit() {
  const [unit, setUnit] = useState<TemperatureUnit>(getTemperatureUnit);
  useEffect(() => {
    const sync = () => setUnit(getTemperatureUnit());
    const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY) sync(); };
    window.addEventListener(UNIT_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(UNIT_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const update = useCallback((next: TemperatureUnit) => setTemperatureUnit(next), []);
  return [unit, update] as const;
}
