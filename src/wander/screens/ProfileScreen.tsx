import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/useAuth';
import { setInterface } from '@/lib/interfacePref';
import { AppShell, Button, Card, Input, Switch, toast, useNav } from '../ui';
import { useAsync } from '../api';

/** The interface switch works for guests too — no sign-in needed. */
export function InterfaceCard() {
  return (
    <Card className="mt-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0"><span className="block font-semibold">Wander Guide interface</span></span>
        <Switch label="Wander Guide interface" checked onChange={(v) => { if (!v) setInterface('classic'); }} />
      </div>
    </Card>
  );
}

export default function ProfileScreen() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { go } = useNav();
  const [f, setF] = useState({ display_name: '', home_city: '', notify_email: true });
  const [pw, setPw] = useState('');
  const extra = useAsync(user ? `prof-extra:${user.id}` : null, async () => {
    if (!user) return { notify_email: true, avatar: undefined };
    const { data } = await supabase.from('profiles').select('notify_email,avatar_url').eq('user_id', user.id).maybeSingle();
    let avatar = data?.avatar_url ?? undefined;
    if (avatar && !avatar.startsWith('http')) avatar = (await supabase.storage.from('avatars').createSignedUrl(avatar, 3600)).data?.signedUrl;
    return { notify_email: data?.notify_email ?? true, avatar };
  });
  useEffect(() => { setF({ display_name: profile?.display_name ?? '', home_city: profile?.home_city ?? '', notify_email: extra.data?.notify_email ?? true }); }, [profile, extra.data]);
  if (!user) return (
    <AppShell title="Settings">
      <Card><p className="font-semibold">You're browsing as a guest</p><p className="mt-1 text-sm text-muted-foreground">Sign in to save trips, join groups and edit your profile.</p><Button className="mt-3" onClick={() => go({ name: 'auth' })}>Sign in</Button></Card>
      <Button variant="outline" className="mt-4 w-full justify-start" onClick={() => go({ name: 'business' })}>Business Account</Button>
      <InterfaceCard />
    </AppShell>
  );
  const save = async () => {
    const { error } = await supabase.from('profiles').update(f).eq('user_id', user.id);
    if (error) return toast.error(error.message);
    toast.success('Profile saved'); refreshProfile();
  };
  const uploadAvatar = async (file: File) => {
    const path = `${user.id}/avatar-${Date.now()}`;
    const up = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
    if (up.error) return toast.error(up.error.message);
    await supabase.from('profiles').update({ avatar_url: path }).eq('user_id', user.id);
    extra.refetch(); refreshProfile();
  };
  const changePw = async () => {
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return toast.error(error.message);
    setPw(''); toast.success('Password updated');
  };
  return (
    <AppShell title="Profile">
      <p className="-mt-2 mb-3 text-sm text-muted-foreground">{user.email}</p>
      <Card className="space-y-3">
        <div className="flex items-center gap-4">
          {extra.data?.avatar ? <img src={extra.data.avatar} alt="" className="h-16 w-16 rounded-full object-cover" /> : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-w-secondary font-display text-2xl">{(f.display_name || user.email || '?')[0]?.toUpperCase()}</div>}
          <label className="cursor-pointer text-sm text-primary">Change photo<input type="file" accept="image/*" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) uploadAvatar(x); }} /></label>
        </div>
        <Input placeholder="Display name" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} />
        <Input placeholder="Home city" value={f.home_city} onChange={(e) => setF({ ...f, home_city: e.target.value })} />
        <div className="flex items-center justify-between text-sm">Email me about invites and trips<Switch label="Email me about invites and trips" checked={f.notify_email} onChange={(v) => setF({ ...f, notify_email: v })} /></div>
        <Button onClick={save}>Save profile</Button>
      </Card>
      <Button variant="outline" className="mt-4 w-full justify-start" onClick={() => go({ name: 'business' })}>Business Account</Button>
      <InterfaceCard />
      <Card className="mt-4 space-y-2">
        <p className="font-semibold">Change password</p>
        <Input type="password" minLength={6} placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <Button variant="outline" onClick={changePw} disabled={pw.length < 6}>Update password</Button>
      </Card>
      <div className="mt-4 flex gap-4 text-sm">
        <a href="https://www.my2tum.com/terms" target="_blank" rel="noreferrer" className="text-muted-foreground">Terms</a>
        <a href="https://www.my2tum.com/privacy" target="_blank" rel="noreferrer" className="text-muted-foreground">Privacy</a>
        <button onClick={async () => { await signOut(); go({ name: 'places' }); }} className="ml-auto font-medium text-w-danger">Sign out</button>
      </div>
    </AppShell>
  );
}
