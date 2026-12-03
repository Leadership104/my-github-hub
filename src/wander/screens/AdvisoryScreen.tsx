import { useState } from 'react';
import { AppShell, Card, Tile } from '../ui';
import { PlaceResults } from './PlaceResults';
import { advisoryTiles, advisories, levels, levelTone } from '../data';
import { useConditions, weatherEmoji } from '../api';

export default function AdvisoryScreen() {
  const { data, coords, loading } = useConditions();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<{ title: string; query: string } | null>(null);
  if (sel) return <AppShell title="Advisory"><PlaceResults {...sel} coords={coords} onBack={() => setSel(null)} /></AppShell>;
  const here = advisories.find((a) => a.code === (data?.countryCode ?? 'US'));
  const w = data?.weather;
  return (
    <AppShell title="Advisory">
      <div className="grid grid-cols-2 gap-5">{advisoryTiles.map((a) => <Tile key={a.t} onClick={() => setSel({ title: a.t, query: a.q })}><img src={a.icon} alt="" className="h-14 w-14 object-contain" />{a.t}</Tile>)}</div>
      <Card className="mt-6">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Current location</p>
        <p className="mt-1 font-display text-xl font-semibold">{here?.flag} {data?.city ? `${data.city}, ` : ''}{data?.country ?? here?.name ?? 'Locating…'}</p>
        {here && <div className="mt-4 grid grid-cols-3 gap-3 text-center text-sm">{[['Safety', `Level ${here.level + 1}`], ['Health', `${here.health} risk`], ['Crime', here.crime]].map(([k, v]) => <div key={k} className="rounded-xl bg-w-secondary p-3"><p className="text-xs text-muted-foreground">{k}</p><p className="font-semibold">{v}</p></div>)}</div>}
      </Card>
      <Card className="mt-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Weather</p>
        {loading && <p className="mt-2 text-sm text-muted-foreground">Loading forecast…</p>}
        {!loading && !w && <p className="mt-2 text-sm text-muted-foreground">Weather isn't available right now.</p>}
        {w && <>
          <div className="mt-2 flex items-center gap-3"><span className="text-4xl">{weatherEmoji(w.code)}</span><div><p className="font-display text-3xl font-bold">{w.temp}°C</p><p className="text-sm text-muted-foreground">{w.text} · feels {w.feels}° · humidity {w.humidity}% · wind {Math.round(w.windKmh)} km/h</p></div></div>
          <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs sm:grid-cols-7">{data!.forecast.map((d) => <div key={d.date} className="rounded-xl bg-w-secondary p-2"><p className="text-muted-foreground">{d.date}</p><p className="text-lg">{weatherEmoji(d.code)}</p><p className="font-semibold">{d.high}° / {d.low}°</p></div>)}</div>
        </>}
      </Card>
      <h2 className="mt-6 font-display text-lg font-semibold">Destinations</h2>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a country" className="mt-2 h-11 w-full rounded-xl border border-border bg-card px-3 text-sm outline-none" />
      <div className="mt-3 space-y-2">{advisories.filter((a) => a.name.toLowerCase().includes(q.toLowerCase())).map((a) => <div key={a.code} className="flex items-center justify-between gap-2 rounded-xl bg-card p-4 shadow-card"><span className="font-medium">{a.flag} {a.name}</span><span className="flex items-center gap-2 text-right text-xs text-muted-foreground"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${levelTone[a.level]}`} />Level {a.level + 1} · {levels[a.level]}</span></div>)}</div>
      <p className="mt-4 text-xs text-muted-foreground">Advisory levels are a general guide. Always check official government guidance before you travel.</p>
    </AppShell>
  );
}
