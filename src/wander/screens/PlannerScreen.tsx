import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/useAuth';
import { AppShell, Button, Card, Input, SignInNeeded, toast, useNav } from '../ui';
import { useAsync } from '../api';

export default function PlannerScreen() {
  const { user } = useAuth();
  const { go } = useNav();
  const empty = { title: '', destination: '', start_date: '', end_date: '', group_id: '' };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const trips = useAsync(user ? `trips:${user.id}` : null, async () => {
    const { data, error } = await supabase.from('trips').select('id,title,destination,start_date,end_date,groups(name)').order('start_date', { ascending: true, nullsFirst: false });
    if (error) throw error; return data;
  });
  const groups = useAsync(user ? `groups-mini:${user.id}` : null, async () => (await supabase.from('groups').select('id,name')).data ?? []);
  if (!user) return <AppShell title="Planner"><SignInNeeded what="trips" /></AppShell>;
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.from('trips').insert({ user_id: user.id, title: f.title, destination: f.destination || null, start_date: f.start_date || null, end_date: f.end_date || null, group_id: f.group_id || null });
    setBusy(false);
    if (error) return toast.error(error.message);
    setF(empty); toast.success('Trip created'); trips.refetch();
  };
  return (
    <AppShell title="Planner">
      <Card>
        <form onSubmit={create} className="grid gap-2 sm:grid-cols-2">
          <p className="font-semibold sm:col-span-2">New trip</p>
          <Input required placeholder="Trip name" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <Input placeholder="Destination" value={f.destination} onChange={(e) => setF({ ...f, destination: e.target.value })} />
          <Input type="date" aria-label="Start date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
          <Input type="date" aria-label="End date" value={f.end_date} min={f.start_date || undefined} onChange={(e) => setF({ ...f, end_date: e.target.value })} />
          <select value={f.group_id} onChange={(e) => setF({ ...f, group_id: e.target.value })} className="h-10 rounded-md border border-border bg-card px-3 text-sm">
            <option value="">Just me</option>
            {groups.data?.map((g) => <option key={g.id} value={g.id}>Share with {g.name}</option>)}
          </select>
          <Button disabled={busy}>Create trip</Button>
        </form>
      </Card>
      <div className="mt-5 space-y-3">
        {trips.data?.length === 0 && <p className="text-sm text-muted-foreground">No trips planned yet.</p>}
        {trips.data?.map((t: any) => (
          <button key={t.id} onClick={() => go({ name: 'trip', id: t.id })} className="block w-full rounded-xl bg-card p-4 text-left shadow-card">
            <p className="font-medium">{t.title}</p>
            <p className="text-xs text-muted-foreground">{[t.destination, t.start_date && `${t.start_date}${t.end_date ? ` → ${t.end_date}` : ''}`, t.groups?.name && `with ${t.groups.name}`].filter(Boolean).join(' · ')}</p>
          </button>
        ))}
      </div>
    </AppShell>
  );
}
