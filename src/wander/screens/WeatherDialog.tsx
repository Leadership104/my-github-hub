import { useState } from 'react';
import { formatTemperature, useTemperatureUnit } from '@/lib/temperatureUnit';
import { Modal } from '../ui';
import { weatherEmoji, type Conditions } from '../api';

function Seg<T extends string>({ value, options, onChange }: { value: T; options: T[]; onChange: (v: T) => void }) {
  return <div className="flex overflow-hidden rounded-md border-2 border-foreground">{options.map((o) => <button key={o} onClick={() => onChange(o)} className={`px-4 py-1.5 text-sm ${o === value ? 'bg-foreground text-background' : 'bg-card'}`}>{o}</button>)}</div>;
}
const Box = ({ v, l }: { v?: string; l: string }) => (
  <div className="flex flex-col items-center justify-center rounded-md bg-card p-3 text-center shadow-card"><p className="font-display text-lg font-bold">{v}</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{l}</p></div>
);
const time = (iso?: string) => iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—';

export function WeatherDialog({ open, onClose, data }: { open: boolean; onClose: () => void; data?: Conditions }) {
  const [unit, setUnit] = useTemperatureUnit();
  const [dist, setDist] = useState<'Km' | 'Miles'>('Km');
  const w = data?.weather;
  const t = (c?: number) => formatTemperature(c, unit);
  const d = (km?: number, s = '') => km == null ? '—' : `${(dist === 'Km' ? km : km * 0.621371).toFixed(1)} ${dist === 'Km' ? 'Km' : 'Mi'}${s}`;
  return (
    <Modal open={open} onClose={onClose} title="Weather">
      <div className="space-y-4">
        <div className="flex flex-wrap justify-center gap-3"><Seg value={unit === 'C' ? '°C' : '°F'} options={['°C', '°F']} onChange={(value) => setUnit(value === '°C' ? 'C' : 'F')} /><Seg value={dist} options={['Km', 'Miles']} onChange={setDist} /></div>
        {!w ? <p className="text-sm text-muted-foreground">Weather isn't available right now.</p> : <>
          <div className="rounded-md bg-card p-3 text-center font-display text-lg font-bold shadow-card">Today's Forecast - {w.summary ?? w.text}</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Box v={t(w.temp)} l={`Feels Like ${t(w.feels)}`} />
            <Box v={weatherEmoji(w.code)} l={w.text} />
            <Box v={d(w.windKmh, '/H')} l="Wind Speed" />
            <Box v={`${t(w.min)} / ${t(w.max)}`} l="Min/Max Temp" />
            <Box v={`${time(w.sunrise)} / ${time(w.sunset)}`} l="Sunrise/Sunset" />
            <Box v={`${w.precip} %`} l="Precipitation Chances" />
            <Box v={w.pressure != null ? `${w.pressure.toFixed(1)} HPA` : '—'} l="Air Pressure" />
            <Box v={d(w.visibilityKm)} l="Visibility" />
            <Box v={`${w.humidity}%`} l="Humidity" />
          </div>
          {data?.airQuality && <div className="rounded-md bg-card p-3 text-center font-display text-lg font-bold shadow-card">Air Quality Index - {data.airQuality.category} ({data.airQuality.aqi})</div>}
          <h3 className="font-display text-xl font-bold">7 Days Weather Forecast</h3>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {data?.forecast.map((f) => <div key={f.date} className="min-w-32 rounded-md bg-card p-3 text-center shadow-card"><p className="font-display text-lg font-bold">{f.date}</p><p className="text-xl">{weatherEmoji(f.code)}</p><p className="text-sm">{f.text}</p><p className="text-sm text-muted-foreground">{t(f.low)} / {t(f.high)}</p></div>)}
          </div>
        </>}
      </div>
    </Modal>
  );
}
