import { useEffect, useState } from 'react';
import { Link as LinkIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/wander/ui';

type Link = { id: string; title: string; url: string };

/** Account-owned Home shortcuts, with visible editing and deletion controls. */
export default function MyLinks() {
  const { user } = useAuth();
  const [links, setLinks] = useState<Link[]>([]);
  const [editor, setEditor] = useState<Link | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Link | null>(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLinks([]); setEditor(null); setDeleting(null); setErr('');
    if (user) {
      supabase.from('user_links').select('id,title,url').eq('user_id', user.id).order('created_at').then(({ data, error }) => {
        if (!active) return;
        setLinks(data ?? []);
        if (error) setErr('Could not load links. Please try again.');
      });
    }
    return () => { active = false; };
  }, [user?.id]);

  const openEditor = (link: Link | 'new') => {
    setEditor(link); setDeleting(null); setErr('');
    setTitle(link === 'new' ? '' : link.title);
    setUrl(link === 'new' ? '' : link.url);
  };
  const close = () => { setEditor(null); setDeleting(null); setErr(''); };

  const save = async () => {
    if (!user || !editor || busy) return;
    let address = url.trim();
    if (address && !/^https?:\/\//i.test(address)) address = 'https://' + address;
    try {
      const parsed = new URL(address);
      if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname.includes('.') || parsed.username || parsed.password || address.length > 2000) throw new Error();
    } catch { setErr('Enter a valid web address'); return; }
    if (!title.trim()) { setErr('Enter a name'); return; }
    setBusy(true); setErr('');
    try {
      const values = { title: title.trim(), url: address };
      const request = editor === 'new'
        ? supabase.from('user_links').insert({ ...values, user_id: user.id })
        : supabase.from('user_links').update(values).eq('id', editor.id).eq('user_id', user.id);
      const { data, error } = await request.select('id,title,url').single();
      if (error || !data) throw new Error();
      setLinks(previous => editor === 'new' ? [...previous.filter(link => link.id !== data.id), data] : previous.map(link => link.id === data.id ? data : link));
      close();
    } catch { setErr('Could not save link. Your changes are still here; please try again.'); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (!user || !deleting || busy) return;
    setBusy(true); setErr('');
    try {
      const { data, error } = await supabase.from('user_links').delete().eq('id', deleting.id).eq('user_id', user.id).select('id').single();
      if (error || !data) throw new Error();
      setLinks(previous => previous.filter(link => link.id !== data.id));
      close();
    } catch { setErr('Could not delete link. Please try again.'); }
    finally { setBusy(false); }
  };

  return (
    <section className="mb-3" aria-label="My Links">
      <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2">My Links</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {links.map(link => (
          <div key={link.id} className="min-w-0 rounded-kipita border border-border bg-card text-center">
            <a href={link.url} target="_blank" rel="noopener noreferrer" className="block p-3 text-sm font-semibold break-words">
              <LinkIcon className="mx-auto mb-1 h-5 w-5 text-kipita-red" />{link.title}
            </a>
            <div className="grid grid-cols-2 border-t border-border">
              <Button variant="ghost" aria-label={`Edit ${link.title}`} title="Edit link" disabled={busy} onClick={() => openEditor(link)} className="min-h-11 px-1 gap-1 text-xs rounded-none">
                <Pencil className="h-3.5 w-3.5 shrink-0" />Edit
              </Button>
              <Button variant="ghost" aria-label={`Delete ${link.title}`} title="Delete link" disabled={busy} onClick={() => { setDeleting(link); setEditor(null); setErr(''); }} className="min-h-11 px-1 gap-1 text-xs rounded-none text-kipita-red">
                <Trash2 className="h-3.5 w-3.5 shrink-0" />Delete
              </Button>
            </div>
          </div>
        ))}
        {user ? (
          <Button variant="outline" disabled={busy} onClick={() => openEditor('new')} className="min-h-11 self-start flex-row border-dashed text-muted-foreground">
            <Plus className="h-4 w-4 shrink-0" />Add link
          </Button>
        ) : <div className="col-span-full text-xs text-muted-foreground">Sign in to add your own links.</div>}
      </div>
      {user && editor && (
        <form onSubmit={e => { e.preventDefault(); void save(); }} className="mt-3 space-y-3 border-t border-border pt-3">
          <h3 className="text-sm font-semibold">{editor === 'new' ? 'Add link' : 'Edit link'}</h3>
          <label className="block text-sm">Link name
            <input autoFocus maxLength={60} disabled={busy} placeholder="Name" value={title} onChange={e => setTitle(e.target.value)} className="mt-1 w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block text-sm">Web address
            <input inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={2000} disabled={busy} placeholder="example.com" value={url} onChange={e => setUrl(e.target.value)} className="mt-1 w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy} className="flex-1">{busy ? 'Saving…' : editor === 'new' ? 'Save' : 'Save changes'}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          </div>
        </form>
      )}
      {user && deleting && (
        <div role="alertdialog" aria-label="Delete link" className="mt-3 space-y-3 border-t border-border pt-3">
          <p className="text-sm break-words">Delete “{deleting.title}”?</p>
          <div className="flex gap-2">
            <Button disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete link'}</Button>
            <Button variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          </div>
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-kipita-red">{err}</p>}
    </section>
  );
}
