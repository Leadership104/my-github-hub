import { useState } from 'react';
import { formatTemperature, useTemperatureUnit } from '@/lib/temperatureUnit';
import { AppShell, Card, Tile } from '../ui';
import { PlaceResults } from './PlaceResults';
import { advisoryTiles } from '../data';
import { AdvisoryDialog } from './AdvisoryDialog';
import { useConditions, weatherEmoji } from '../api';

export default function AdvisoryScreen() {
  const { data, coords, loading } = useConditions();
  const [temperatureUnit] = useTemperatureUnit();
  const [safety, setSafety] = useState(false);
  const [sel, setSel] = useState<{ title: string; query: string } | null>(null);
  if (sel) return <AppShell title="Advisory"><PlaceResults {...sel} coords={coords} onBack={() => setSel(null)} /></AppShell>;

  const w = data?.weather;
  return (
    <AppShell title="Advisory">
      <div className="grid grid-cols-2 gap-5">{advisoryTiles.map((a) => <Tile key={a.t} onClick={() => setSel({ title: a.t, query: a.q })}><img src={a.icon} alt="" className="h-14 w-14 object-contain" />{a.t}</Tile>)}</div>
      <button onClick={() => setSafety(true)} className="mt-6 w-full rounded-md border border-border bg-card p-4 text-left font-semibold">Local safety & travel advisory →</button>
      <AdvisoryDialog open={safety} onClose={() => setSafety(false)} />
      <Card className="mt-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Weather</p>
        {loading && <p className="mt-2 text-sm text-muted-foreground">Loading forecast…</p>}
        {!loading && !w && <p className="mt-2 text-sm text-muted-foreground">Weather isn't available right now.</p>}
        {w && <>
          <div className="mt-2 flex items-center gap-3"><span className="text-4xl">{weatherEmoji(w.code)}</span><div><p className="font-display text-3xl font-bold">{formatTemperature(w.temp, temperatureUnit)}</p><p className="text-sm text-muted-foreground">{w.text} · feels {formatTemperature(w.feels, temperatureUnit)} · humidity {w.humidity}% · wind {Math.round(w.windKmh)} km/h</p></div></div>
          <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs sm:grid-cols-7">{data?.forecast.map((d) => <div key={d.date} className="rounded-xl bg-w-secondary p-2"><p className="text-muted-foreground">{d.date}</p><p className="text-lg">{weatherEmoji(d.code)}</p><p className="font-semibold">{formatTemperature(d.high, temperatureUnit)} / {formatTemperature(d.low, temperatureUnit)}</p></div>)}</div>
        </>}
      </Card>
    </AppShell>
  );
}
