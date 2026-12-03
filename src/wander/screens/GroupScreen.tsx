import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/useAuth';
import { AppShell, Button, Card, Input, SignInNeeded, toast, useNav } from '../ui';
import { useAsync } from '../api';

export default function GroupScreen({ id }: { id: string }) {
  const { user } = useAuth();
  const { go } = useNav();
  const [email, setEmail] = useState('');
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const q = useAsync(user ? `group:${id}` : null, async () => {
    const [g, m, inv, trips, photos, messages] = await Promise.all([
      supabase.from('groups').select('*').eq('id', id).single(),
      supabase.from('group_members').select('user_id,role').eq('group_id', id),
      supabase.from('group_invites').select('id,email,status').eq('group_id', id).eq('status', 'pending'),
      supabase.from('trips').select('id,title,destination,start_date').eq('group_id', id),
      supabase.from('group_photos').select('id,path,caption,user_id').eq('group_id', id).order('created_at', { ascending: false }),
      supabase.from('group_messages').select('id,user_id,message,created_at').eq('group_id',id).order('created_at').limit(100),
    ]);
    if (g.error) throw g.error;
    const ids = (m.data ?? []).map((x) => x.user_id);
    const { data: profiles } = await supabase.from('profiles').select('user_id,display_name').in('user_id', ids);
    const ph = await Promise.all((photos.data ?? []).map(async (p) => ({ ...p, url: (await supabase.storage.from('group-photos').createSignedUrl(p.path, 3600)).data?.signedUrl })));
    return { group: g.data, members: (m.data ?? []).map((x) => ({ ...x, name: profiles?.find((p) => p.user_id === x.user_id)?.display_name ?? 'Traveler' })), invites: inv.data ?? [], trips: trips.data ?? [], photos: ph, messages: messages.data || [] };
  });
  if (!user) return <AppShell title="Group"><SignInNeeded what="groups" /></AppShell>;
  if (q.loading && !q.data) return <AppShell title="Group"><Card>Loading…</Card></AppShell>;
  if (!q.data) return <AppShell title="Group"><Card>Group not found.</Card></AppShell>;
  const d = q.data;
  const isOwner = d.group.owner_id === user.id;
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('group_invites').insert({ group_id: id, email: email.trim().toLowerCase(), invited_by: user.id });
    if (error) return toast.error(error.message);
    setEmail(''); toast.success("Invite sent — they'll see it under Groups when they sign in."); q.refetch();
  };
  const upload = async (file: File) => {
    setUploading(true);
    try {
      const path = `${id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.]/g, '_')}`;
      const up = await supabase.storage.from('group-photos').upload(path, file); if (up.error) throw up.error;
      const { error } = await supabase.from('group_photos').insert({ group_id: id, path, user_id: user.id }); if (error) throw error;
      q.refetch();
    } catch (e) { toast.error((e as Error).message); } finally { setUploading(false); }
  };
  const removeMember = async (uid: string) => {
    const { error } = await supabase.from('group_members').delete().eq('group_id', id).eq('user_id', uid);
    if (error) return toast.error(error.message);
    if (uid === user.id) go({ name: 'groups' }); else q.refetch();
  };
  const deleteGroup = async () => { if (!confirm('Delete this group?')) return; const { error } = await supabase.from('groups').delete().eq('id', id); if (error) return toast.error(error.message); go({ name: 'groups' }); };
  return (
    <AppShell title={d.group.name}>
      <button onClick={() => go({ name: 'groups' })} className="mb-3 inline-block text-sm text-primary">← All groups</button>
      {d.group.description && <p className="mb-3 text-sm text-muted-foreground">{d.group.description}</p>}
      <Card>
        <p className="font-semibold">Members</p>
        <ul className="mt-2 space-y-2 text-sm">{d.members.map((m) => <li key={m.user_id} className="flex items-center justify-between"><span>{m.name} {m.role === 'owner' && <span className="text-xs text-muted-foreground">(owner)</span>}</span>{m.role !== 'owner' && (isOwner || m.user_id === user.id) && <button onClick={() => removeMember(m.user_id)} className="text-xs text-w-danger">{m.user_id === user.id ? 'Leave' : 'Remove'}</button>}</li>)}</ul>
        {isOwner && <form onSubmit={invite} className="mt-4 flex gap-2"><Input type="email" required placeholder="Invite by email" value={email} onChange={(e) => setEmail(e.target.value)} /><Button>Invite</Button></form>}
        {d.invites.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Pending: {d.invites.map((i) => i.email).join(', ')}</p>}
      </Card>
      <Card className="mt-4">
        <div className="flex items-center justify-between"><p className="font-semibold">Group trips</p><button onClick={() => go({ name: 'planner' })} className="text-sm text-primary">Plan a trip</button></div>
        {d.trips.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No shared trips yet.</p> : <ul className="mt-2 space-y-1 text-sm">{d.trips.map((t) => <li key={t.id}><button onClick={() => go({ name: 'trip', id: t.id })} className="text-primary">{t.title}</button> {t.destination && <span className="text-muted-foreground">· {t.destination}</span>}</li>)}</ul>}
      </Card>
      <Card className="mt-4">
        <div className="flex items-center justify-between"><p className="font-semibold">Photos</p><label className="cursor-pointer text-sm text-primary">{uploading ? 'Uploading…' : 'Add photo'}<input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} /></label></div>
        {d.photos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No photos yet.</p> : <div className="mt-3 grid grid-cols-3 gap-2">{d.photos.map((p) => p.url && <a key={p.id} href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={p.caption ?? 'Group photo'} className="aspect-square w-full rounded-lg object-cover" /></a>)}</div>}
      </Card>
      <Card className="mt-4"><p className="font-semibold">Group chat</p><div className="my-3 space-y-3">{d.messages.map(m=><div key={m.id} className="rounded-md bg-muted p-3"><p className="text-xs text-muted-foreground">{d.members.find(x=>x.user_id===m.user_id)?.name || 'Traveler'}</p><p className="text-sm">{m.message}</p></div>)}</div><form className="flex gap-2" onSubmit={async e=>{e.preventDefault();if(!message.trim())return;const {error}=await supabase.from('group_messages').insert({group_id:id,user_id:user.id,message:message.trim()});if(error)return toast.error(error.message);setMessage('');q.refetch();}}><Input required placeholder="Type a message…" value={message} onChange={e=>setMessage(e.target.value)} /><Button>Send</Button></form></Card>
      {isOwner && <button onClick={deleteGroup} className="mt-4 text-sm text-w-danger">Delete group</button>}
    </AppShell>
  );
}
