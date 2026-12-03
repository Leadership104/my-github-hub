import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/useAuth';
import { useSharedApp } from '@/lib/sharedApp';
import { AppShell, Button, Card, Input, toast, useNav } from '../ui';
import { useAsync } from '../api';
export default function PlannerScreen() {
  const { user } = useAuth();
  const { trips, saveTrips, tripsReady } = useSharedApp();
  const { go } = useNav();
  const empty = { title: '', destination: '', start_date: '', end_date: '', group_id: '' };
  const [f, setF] = useState(empty);
  const groups = useAsync(user ? `groups-mini:${user.id}` : null, async () => (await supabase.from('groups').select('id,name')).data ?? []);
  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim() || f.end_date && f.start_date && f.end_date < f.start_date) return;
    saveTrips([{ id: crypto.randomUUID(), title: f.title.trim(), dest: f.destination.trim() || f.title.trim(), country: '', emoji: '✈️', start: f.start_date, end: f.end_date, notes: '', status: 'upcoming', items: [], bookings: [], groupId: f.group_id || undefined, ownerId: user?.id }, ...trips]);
    setF(empty); toast.success('Trip created');
  };
  return <AppShell title="Planner">
    <Card><form onSubmit={create} className="grid gap-2 sm:grid-cols-2">
      <p className="font-semibold sm:col-span-2">New trip</p>
      <Input required placeholder="Trip name" value={f.title} onChange={e => setF({...f,title:e.target.value})} />
      <Input placeholder="Destination" value={f.destination} onChange={e => setF({...f,destination:e.target.value})} />
      <Input type="date" aria-label="Start date" value={f.start_date} onChange={e => setF({...f,start_date:e.target.value})} />
      <Input type="date" aria-label="End date" min={f.start_date || undefined} value={f.end_date} onChange={e => setF({...f,end_date:e.target.value})} />
      {user && <select value={f.group_id} onChange={e => setF({...f,group_id:e.target.value})} className="h-10 rounded-md border border-border bg-card px-3 text-sm"><option value="">Just me</option>{groups.data?.map(g => <option key={g.id} value={g.id}>Share with {g.name}</option>)}</select>}
      <Button disabled={!tripsReady}>Create trip</Button>
    </form></Card>
    <div className="mt-5 space-y-3">{!tripsReady && <p>Loading trips…</p>}{tripsReady && trips.length === 0 && <p className="text-sm text-muted-foreground">No trips planned yet.</p>}
      {trips.map(t => <Button key={t.id} variant="ghost" onClick={() => go({name:'trip',id:t.id})} className="block w-full bg-card p-4 text-left shadow-card"><p className="font-medium">{t.title || t.dest}</p><p className="text-xs text-muted-foreground">{[t.dest, t.start && `${t.start}${t.end ? ` → ${t.end}` : ''}`].filter(Boolean).join(' · ')}</p></Button>)}
    </div>
  </AppShell>;
}
