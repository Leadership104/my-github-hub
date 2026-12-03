import { Star, Phone, Globe, MapPinned, Clock, Heart, Share2 } from 'lucide-react';
import { useFavorites } from '@/lib/favorites';
import { sharePlace } from '@/lib/share';
import { notify } from '@/lib/toast';
import { AppShell, Button, Card, useNav } from '../ui';
import { useAsync, wander } from '../api';

type D = { lat: number; lng: number; id: string; name: string; address: string; phone?: string; website?: string; mapsUrl?: string; rating?: number; reviewsCount?: number; openNow?: boolean; hours: string[]; summary?: string; photoRefs: { name: string; attribution: string }[]; reviews: { author: string; rating: number; text: string; when: string }[] };
export default function PlaceDetailScreen({ id }: { id: string }) {
  const { back } = useNav();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { data: p, loading, error } = useAsync<D>(`place:${id}`, () => wander('details', { id }));
  const names = p?.photoRefs?.map((x) => x.name) ?? [];
  const ph = useAsync<Record<string, string>>(names.length ? `placeph:${id}` : null, () => wander('photos', { names, width: 800 }));
  const photos = (p?.photoRefs ?? []).flatMap((x) => (ph.data?.[x.name] ? [{ ...x, url: ph.data[x.name] }] : []));
  return (
    <AppShell title={p?.name ?? 'Place'}>
      <button onClick={back} className="mb-3 inline-block text-sm text-primary">← Back to places</button>
      {loading && <Card>Loading…</Card>}
      {error && <Card className="text-w-danger">Couldn't load this place.</Card>}
      {p && !loading && <div className="space-y-4">
        <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{p.address}</p><div className="flex shrink-0 gap-2"><Button variant="ghost" aria-label="Save place" onClick={()=>toggleFavorite({placeId:p.id,name:p.name,address:p.address,lat:p.lat,lng:p.lng,rating:p.rating||null,photoUrl:photos[0]?.url||null,mapsUrl:p.mapsUrl||null,website:p.website||null,phone:p.phone||null,typeLabel:null})}><Heart className={`h-5 w-5 ${isFavorite(p.id)?'fill-primary text-primary':''}`}/></Button><Button variant="ghost" aria-label="Share place" onClick={async()=>{const status=await sharePlace({...p,mapsUrl:p.mapsUrl});notify(status==='copied'?'Location link copied':status==='failed'?'Sharing was cancelled':'Location shared');}}><Share2 className="h-5 w-5"/></Button></div></div>
        {photos.length > 0 && <div className="flex snap-x gap-3 overflow-x-auto">{photos.map((x) => <figure key={x.url} className="w-72 shrink-0 snap-start"><img src={x.url} alt={p.name} className="h-48 w-72 rounded-xl object-cover" />{x.attribution && <figcaption className="mt-1 text-[10px] text-muted-foreground">Photo: {x.attribution}</figcaption>}</figure>)}</div>}
        <Card className="space-y-2 text-sm">
          {p.rating && <p className="flex items-center gap-1 font-medium"><Star className="h-4 w-4 fill-w-accent text-w-accent" />{p.rating.toFixed(1)} · {p.reviewsCount} reviews {p.openNow !== undefined && <span className={p.openNow ? 'text-w-success' : 'text-w-danger'}>· {p.openNow ? 'Open now' : 'Closed'}</span>}</p>}
          {p.summary && <p className="text-muted-foreground">{p.summary}</p>}
          {p.phone && <a href={`tel:${p.phone}`} className="flex items-center gap-2"><Phone className="h-4 w-4 text-primary" />{p.phone}</a>}
          {p.website && <a href={p.website} target="_blank" rel="noreferrer" className="flex items-center gap-2"><Globe className="h-4 w-4 text-primary" />Website</a>}
          {p.mapsUrl && <a href={p.mapsUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2"><MapPinned className="h-4 w-4 text-primary" />Directions in Google Maps</a>}
        </Card>
        {p.hours.length > 0 && <Card><p className="mb-2 flex items-center gap-2 font-semibold"><Clock className="h-4 w-4 text-primary" />Opening hours</p><ul className="space-y-1 text-sm text-muted-foreground">{p.hours.map((h) => <li key={h}>{h}</li>)}</ul></Card>}
        {p.reviews.length > 0 && <div><h2 className="font-display text-lg font-semibold">Reviews</h2><div className="mt-2 space-y-2">{p.reviews.map((r, i) => <Card key={i}><p className="text-sm font-medium">{r.author} · {'★'.repeat(r.rating)} <span className="text-xs text-muted-foreground">{r.when}</span></p><p className="mt-1 text-sm text-muted-foreground">{r.text}</p></Card>)}</div></div>}
      </div>}
    </AppShell>
  );
}
