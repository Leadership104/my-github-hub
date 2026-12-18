import OfflineMapsButton from '@/components/OfflineMapsButton';
import { useState } from 'react';
import { Mic, Search } from 'lucide-react';
import { useFavorites } from '@/lib/favorites';
import { AppShell, Tile, Button, useNav } from '../ui';
import { PlaceResults } from './PlaceResults';
import { useLocation } from '../api';
import { placeTiles, tileQuery, type PlaceCat } from '../data';

const cats = Object.keys(placeTiles) as PlaceCat[];
function SearchBar({ onSearch }: { onSearch: (q: string) => void }) {
  const [q, setQ] = useState('');
  const listen = () => {
    const w = window as unknown as Record<string, any>;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition; if (!SR) return;
    const r = new SR(); r.lang = 'en-US';
    r.onresult = (e: any) => { const t = e.results[0][0].transcript as string; setQ(t); onSearch(t); };
    r.start();
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) onSearch(q.trim()); }} className="mx-auto flex max-w-xl items-center gap-2 rounded-md bg-w-secondary px-4">
      <button type="button" onClick={listen} aria-label="Voice search"><Mic className="h-5 w-5" /></button>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..." className="h-12 min-w-0 flex-1 bg-transparent outline-none" />
      <button type="submit" aria-label="Search"><Search className="h-5 w-5" /></button>
    </form>
  );
}
export default function PlacesScreen() {
  const coords = useLocation();
  const { favorites } = useFavorites();
  const {go} = useNav();
  const [cat, setCat] = useState<PlaceCat>('Restaurants');
  const [sel, setSel] = useState<{ title: string; query: string } | null>(null);
  if (sel) return <AppShell title="Places"><PlaceResults {...sel} coords={coords} onBack={() => setSel(null)} /></AppShell>;
  return (
    <AppShell title="Places">
      <div className="grid grid-cols-2 gap-3 min-[400px]:grid-cols-3">
        {cats.map((c) => <Button key={c} variant="ghost" onClick={() => setCat(c)} aria-pressed={c === cat} className={`min-h-12 min-w-0 !px-2 py-3 text-primary-foreground ${c === cat ? 'bg-primary hover:bg-primary' : 'bg-muted-foreground hover:bg-muted-foreground'}`}><span className="min-w-0 whitespace-normal text-sm leading-5 tracking-normal [overflow-wrap:anywhere]">{c}</span></Button>)}
      </div>
      <div className="mt-4"><OfflineMapsButton /></div>
      <div className="mt-5"><SearchBar onSearch={(q) => setSel({ title: q, query: q })} /></div>
      {favorites.length>0 && <section className="mt-5"><h2 className="text-sm font-semibold">Saved locations</h2><div className="mt-2 flex gap-2 overflow-x-auto">{favorites.map(p=><Button key={p.placeId} variant="outline" className="max-w-[16rem] shrink-0 whitespace-normal text-left [overflow-wrap:anywhere]" onClick={()=>go({name:'place',id:p.placeId})}>{p.name}</Button>)}</div></section>}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5">{placeTiles[cat].map((t) => <Tile key={t} onClick={() => setSel({ title: t, query: tileQuery(cat, t) })}>{t}</Tile>)}</div>
    </AppShell>
  );
}
