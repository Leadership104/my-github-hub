import { useMemo, useState } from 'react';
import { ArrowLeft, Phone, Map, Info, Star } from 'lucide-react';
import { useAsync, wander, type Coords } from '../api';
import { milesBetween } from '../data';
import { useNav } from '../ui';

type P = { id: string; name: string; address: string; rating?: number; reviews?: number; openNow?: boolean; lat: number; lng: number; phone?: string; photoName?: string };

export function PlaceResults({ title, query, coords, onBack }: { title: string; query: string; coords: Coords; onBack: () => void }) {
  const { go } = useNav();
  const [openOnly, setOpenOnly] = useState(false);
  const [sort, setSort] = useState<'distance' | 'rating'>('distance');
  const k = `${query}|${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;
  const q = useAsync<P[]>(`search:${k}`, () => wander('search', { ...coords, query }));
  const names = useMemo(() => (q.data ?? []).flatMap((p) => (p.photoName ? [p.photoName] : [])), [q.data]);
  const photos = useAsync<Record<string, string>>(names.length ? `ph:${k}` : null, () => wander('photos', { names, width: 200 }));
  const list = useMemo(() => {
    const rows = (Array.isArray(q.data) ? q.data : []).filter((p) => p.lat != null).map((p) => ({ ...p, miles: milesBetween(coords, p) })).filter((p) => !openOnly || p.openNow);
    return rows.sort((a, b) => (sort === 'rating' ? (b.rating ?? 0) - (a.rating ?? 0) : a.miles - b.miles));
  }, [q.data, openOnly, sort, coords]);
  return (
    <section>
      <button onClick={onBack} aria-label="Back" className="p-1"><ArrowLeft className="h-6 w-6" /></button>
      <h2 className="mt-1 font-display text-2xl font-bold">Showing results for {title}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={() => setOpenOnly(!openOnly)} className="flex items-center gap-2 rounded-full border-2 border-foreground px-4 py-1.5 text-sm"><span className={`h-4 w-4 rounded-full border ${openOnly ? 'border-w-success bg-w-success' : 'bg-muted'}`} />Show only Currently Open</button>
        <select value={sort} onChange={(e) => setSort(e.target.value as 'distance' | 'rating')} className="border-b border-border bg-transparent py-1.5 text-sm outline-none" aria-label="Sort"><option value="distance">Sort by Distance</option><option value="rating">Sort by Rating</option></select>
      </div>
      <div className="mt-4 space-y-3">
        {q.loading && <p className="text-sm text-muted-foreground">Finding places…</p>}
        {q.error && <p className="text-sm text-w-danger">Couldn't load places right now. Please try again.</p>}
        {q.data && !q.loading && list.length === 0 && <p className="text-sm text-muted-foreground">No places found.</p>}
        {list.map((p) => {
          const photo = p.photoName ? photos.data?.[p.photoName] : undefined;
          return (
            <article key={p.id} className="bg-card p-4 shadow-card">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 sm:gap-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-primary bg-muted sm:h-24 sm:w-24">{photo && <img src={photo} alt={p.name} className="h-full w-full object-cover" loading="lazy" />}</div>
                <div className="min-w-0">
                  <div className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-2"><p className="font-display text-lg font-bold leading-7">{p.name}</p>{p.openNow !== undefined && <span className={`text-sm font-semibold ${p.openNow ? 'text-w-success' : 'text-w-danger'}`}>{p.openNow ? 'OPEN' : 'Closed'}</span>}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 text-sm"><span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-w-accent text-w-accent" />{(p.rating ?? 0).toFixed(1)} ({p.reviews ?? 0})</span><span>{p.miles.toFixed(2)} mi Away</span></div>
                  <p className="mt-2 text-sm leading-6">{p.address}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-center text-xs font-medium sm:text-sm">
                {p.phone ? <a href={`tel:${p.phone}`} className="flex flex-col items-center gap-1 sm:flex-row sm:justify-center"><span className="rounded-full bg-w-success p-2 text-primary-foreground"><Phone className="h-4 w-4" /></span>CALL</a> : <span className="flex flex-col items-center gap-1 opacity-40 sm:flex-row sm:justify-center"><span className="rounded-full bg-w-success p-2 text-primary-foreground"><Phone className="h-4 w-4" /></span>CALL</span>}
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&destination_place_id=${p.id}`} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 sm:flex-row sm:justify-center"><span className="rounded-full bg-w-perks p-2 text-primary-foreground"><Map className="h-4 w-4" /></span>DIRECTIONS</a>
                <button onClick={() => go({ name: 'place', id: p.id })} className="flex flex-col items-center gap-1 sm:flex-row sm:justify-center"><span className="rounded-full bg-primary p-2 text-primary-foreground"><Info className="h-4 w-4" /></span>MORE INFO</button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
