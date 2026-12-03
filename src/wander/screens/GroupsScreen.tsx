import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/useAuth';
import { AppShell, Button, Card, Input, SignInNeeded, toast, useNav } from '../ui';
import { useAsync } from '../api';

export default function GroupsScreen() {
  const { user } = useAuth();
  const { go } = useNav();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const groups = useAsync(user ? `groups:${user.id}` : null, async () => {
    const { data, error } = await supabase.from('groups').select('id,name,description,group_members(count)').order('created_at', { ascending: false });
    if (error) throw error; return data;
  });
  const invites = useAsync(user?.email ? `invites:${user.id}` : null, async () => {
    if (!user?.email) return [];
    const { data, error } = await supabase.from('group_invites').select('id,group_id,status,email').eq('status', 'pending').ilike('email', user.email);
    if (error) throw error; return data;
  });
  if (!user) return <AppShell title="Groups"><SignInNeeded what="groups" /></AppShell>;
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); if (!name.trim()) return;
    const { error } = await supabase.from('groups').insert({ name: name.trim(), description: desc || null, owner_id: user.id });
    if (error) return toast.error(error.message);
    setName(''); setDesc(''); toast.success('Group created'); groups.refetch();
  };
  const respond = async (id: string, accept: boolean) => {
    const { error } = accept ? await supabase.rpc('accept_invite', { _invite: id }) : await supabase.from('group_invites').update({ status: 'declined' }).eq('id', id);
    if (error) return toast.error(error.message);
    invites.refetch(); groups.refetch();
  };
  return (
    <AppShell title="Groups">
      {!!invites.data?.length && <Card className="mb-4"><p className="font-semibold">Pending invites</p>{invites.data.map((i) => <div key={i.id} className="mt-2 flex items-center justify-between text-sm"><span>You've been invited to a group</span><div className="flex gap-2"><Button onClick={() => respond(i.id, true)}>Join</Button><Button variant="outline" onClick={() => respond(i.id, false)}>Decline</Button></div></div>)}</Card>}
      <Card>
        <form onSubmit={create} className="space-y-2">
          <p className="font-semibold">Create a group</p>
          <Input placeholder="Group name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <Button>Create group</Button>
        </form>
      </Card>
      <div className="mt-5 space-y-3">
        {groups.data?.length === 0 && <p className="text-sm text-muted-foreground">No groups yet.</p>}
        {groups.data?.map((g: any) => <button key={g.id} onClick={() => go({ name: 'group', id: g.id })} className="block w-full rounded-xl bg-card p-4 text-left shadow-card"><p className="font-medium">{g.name}</p><p className="text-xs text-muted-foreground">{g.group_members?.[0]?.count ?? 1} members{g.description ? ` · ${g.description}` : ''}</p></button>)}
      </div>
    </AppShell>
  );
}
