import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/useAuth';
import { AppShell, Button, Card, Input, SignInNeeded, toast, useNav } from '../ui';
import { useAsync } from '../api';

export default function TripScreen({ id }: { id: string }) {
  const { user } = useAuth();
  const { go } = useNav();
  const [item, setItem] = useState({ day: '', time: '', title: '', place: '' });
  const q = useAsync(user ? `trip:${id}` : null, async () => {
    const t = await supabase.from('trips').select('*').eq('id', id).single(); if (t.error) throw t.error;
    const i = await supabase.from('trip_items').select('*').eq('trip_id', id).order('day', { nullsFirst: true }).order('time');
    return { trip: t.data, items: i.data ?? [] };
  });
  if (!user) return <AppShell title="Trip"><SignInNeeded what="trips" /></AppShell>;
  if (q.loading && !q.data) return <AppShell title="Trip"><Card>Loading…</Card></AppShell>;
  if (!q.data) return <AppShell title="Trip"><Card>Trip not found.</Card></AppShell>;
  const { trip, items } = q.data;
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('trip_items').insert({ trip_id: id, title: item.title, place: item.place || null, day: item.day || null, time: item.time || null });
    if (error) return toast.error(error.message);
    setItem({ ...item, time: '', title: '', place: '' }); q.refetch();
  };
  const toggle = async (iid: string, done: boolean) => { await supabase.from('trip_items').update({ done }).eq('id', iid); q.refetch(); };
  const del = async (iid: string) => { await supabase.from('trip_items').delete().eq('id', iid); q.refetch(); };
  const saveNotes = async (notes: string) => { const { error } = await supabase.from('trips').update({ notes }).eq('id', id); if (error) toast.error(error.message); else { toast.success('Notes saved'); q.refetch(); } };
  const deleteTrip = async () => { if (!confirm('Delete this trip?')) return; const { error } = await supabase.from('trips').delete().eq('id', id); if (error) return toast.error(error.message); go({ name: 'planner' }); };
  const days = Array.from(new Set(items.map((i) => i.day ?? 'Anytime')));
  return (
    <AppShell title={trip.title}>
      <button onClick={() => go({ name: 'planner' })} className="mb-1 inline-block text-sm text-primary">← All trips</button>
      <p className="mb-3 text-sm text-muted-foreground">{[trip.destination, trip.start_date && `${trip.start_date}${trip.end_date ? ` → ${trip.end_date}` : ''}`].filter(Boolean).join(' · ')}</p>
      <Card>
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-4">
          <Input type="date" aria-label="Day" value={item.day} min={trip.start_date ?? undefined} max={trip.end_date ?? undefined} onChange={(e) => setItem({ ...item, day: e.target.value })} />
          <Input type="time" aria-label="Time" value={item.time} onChange={(e) => setItem({ ...item, time: e.target.value })} />
          <Input required placeholder="Activity" value={item.title} onChange={(e) => setItem({ ...item, title: e.target.value })} />
          <Input placeholder="Place" value={item.place} onChange={(e) => setItem({ ...item, place: e.target.value })} />
          <Button className="sm:col-span-4">Add to plan</Button>
        </form>
      </Card>
      {items.length === 0 && <p className="mt-4 text-sm text-muted-foreground">Nothing planned yet — add your first activity.</p>}
      {days.map((d) => (
        <section key={d} className="mt-5">
          <h2 className="font-display text-lg font-semibold">{d}</h2>
          <div className="mt-2 space-y-2">{items.filter((i) => (i.day ?? 'Anytime') === d).map((i) => (
            <div key={i.id} className="flex items-center gap-3 rounded-xl bg-card p-3 shadow-card">
              <input type="checkbox" checked={i.done} onChange={(e) => toggle(i.id, e.target.checked)} className="h-4 w-4 accent-primary" />
              <div className={`flex-1 ${i.done ? 'line-through opacity-60' : ''}`}><p className="text-sm font-medium">{i.time && <span className="text-primary">{i.time} · </span>}{i.title}</p>{i.place && <p className="text-xs text-muted-foreground">{i.place}</p>}</div>
              <button onClick={() => del(i.id)} aria-label="Remove"><Trash2 className="h-4 w-4 text-muted-foreground" /></button>
            </div>
          ))}</div>
        </section>
      ))}
      <Card className="mt-5">
        <p className="mb-2 font-semibold">Notes</p>
        <textarea defaultValue={trip.notes ?? ''} onBlur={(e) => e.target.value !== (trip.notes ?? '') && saveNotes(e.target.value)} placeholder="Packing list, confirmation numbers…" className="min-h-24 w-full rounded-md border border-border bg-card p-3 text-sm outline-none" />
      </Card>
      {trip.user_id === user.id && <button onClick={deleteTrip} className="mt-4 text-sm text-w-danger">Delete trip</button>}
    </AppShell>
  );
}
