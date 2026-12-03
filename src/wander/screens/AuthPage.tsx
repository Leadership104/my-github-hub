import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable/index';
import { useAuth } from '@/auth/useAuth';
import { setInterface } from '@/lib/interfacePref';
import logo from '@/assets/kipita-logo.png';
import { Button, Input, toast, useNav } from '../ui';

function GoogleG() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.170 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.980-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>;
}

export default function AuthPage() {
  const { user } = useAuth();
  const { go } = useNav();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) go({ name: 'places' }); }, [user, go]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (mode === 'in') { const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error; }
      else if (mode === 'up') { const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, data: { display_name: name } } }); if (error) throw error; toast.success('Check your email to confirm your account.'); setMode('in'); }
      else { const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }); if (error) throw error; toast.success('Password reset link sent.'); setMode('in'); }
    } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  };
  const oauth = async () => {
    const r = await lovable.auth.signInWithOAuth('google', { redirect_uri: window.location.origin });
    if (r.error) toast.error(r.error.message ?? 'Sign-in failed');
  };
  const title = mode === 'in' ? 'Welcome back' : mode === 'up' ? 'Create your account' : 'Reset your password';
  const sub = mode === 'in' ? 'Sign in to continue your journey.' : mode === 'up' ? 'Start exploring with Kipita.' : "We'll email you a reset link.";
  return (
    <div className="flex min-h-screen justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <img src={logo} alt="Kipita" className="mx-auto h-14 w-14 object-contain" />
        <h1 className="mt-4 text-center font-display text-3xl font-extrabold">{title}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">{sub}</p>
        {mode !== 'forgot' && <>
          <Button type="button" variant="outline" className="mt-6 h-12 w-full rounded-xl font-semibold" onClick={oauth}><GoogleG />Continue with Google</Button>
          <div className="my-5 flex items-center gap-3 text-xs font-semibold text-muted-foreground"><span className="h-px flex-1 bg-border" />OR<span className="h-px flex-1 bg-border" /></div>
        </>}
        <form onSubmit={submit} className={`space-y-3 ${mode === 'forgot' ? 'mt-6' : ''}`}>
          {mode === 'up' && <label className="block text-sm font-semibold text-muted-foreground">Name<Input className="mt-1 h-12 rounded-xl" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required /></label>}
          <label className="block text-sm font-semibold text-muted-foreground">Email<Input className="mt-1 h-12 rounded-xl" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          {mode !== 'forgot' && <label className="block text-sm font-semibold text-muted-foreground">Password<Input className="mt-1 h-12 rounded-xl" type="password" placeholder="At least 6 characters" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>}
          <Button className="h-12 w-full rounded-xl font-bold" disabled={busy}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Sign up' : 'Send reset link'}</Button>
        </form>
        {mode === 'in' && <Button type="button" variant="outline" className="mt-3 h-12 w-full rounded-xl font-semibold" onClick={() => go({ name: 'places' })}>Continue as guest</Button>}
        <button type="button" onClick={() => setInterface('classic')} className="mt-3 block w-full text-center text-xs font-semibold text-muted-foreground underline">Switch to original interface</button>
        <div className="mt-5 space-y-1 text-center text-sm">
          {mode === 'in' && <button onClick={() => setMode('forgot')} className="block w-full text-primary">Forgot password?</button>}
          <p className="text-muted-foreground">{mode === 'in' ? 'New here? ' : 'Already have an account? '}<button className="text-primary" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create an account' : 'Sign in'}</button></p>
        </div>
      </div>
    </div>
  );
}
