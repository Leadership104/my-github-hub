import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/auth/useAuth';

type Link = { id: string; title: string; url: string };

/** User-added shortcut tiles on Home. Opens each link in a new browser tab. */
export default function MyLinks() {
  const { user } = useAuth();
  const [links, setLinks] = useState<Link[]>([]);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!user) { setLinks([]); return; }
    supabase.from('user_links').select('id,title,url').order('created_at').then(({ data }) => setLinks(data ?? []));
  }, [user?.id]);

  const add = async () => {
    let u = url.trim();
    if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    try { new URL(u); } catch { setErr('Enter a valid web address'); return; }
    if (!title.trim()) { setErr('Enter a name'); return; }
    const { data, error } = await supabase.from('user_links').insert({ title: title.trim().slice(0, 60), url: u }).select('id,title,url').single();
    if (error || !data) { setErr('Could not save link'); return; }
    setLinks([...links, data]); setTitle(''); setUrl(''); setErr(''); setAdding(false);
  };
  const remove = async (id: string) => {
    await supabase.from('user_links').delete().eq('id', id);
    setLinks(links.filter(l => l.id !== id));
  };

  return (
    <section className="mb-3">
      <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2">My Links</div>
      <div className="grid grid-cols-3 gap-2">
        {links.map(l => (
          <div key={l.id} className="relative rounded-kipita border border-border bg-card p-2 text-center">
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="block text-xs font-semibold truncate">
              <span className="ms block text-kipita-red text-xl">link</span>{l.title}
            </a>
            <button aria-label={`Remove ${l.title}`} onClick={() => remove(l.id)} className="absolute top-0.5 right-1 text-muted-foreground text-xs">×</button>
          </div>
        ))}
        {user ? (
          <button onClick={() => setAdding(true)} className="rounded-kipita border border-dashed border-border p-2 text-xs font-semibold text-muted-foreground">
            <span className="ms block text-xl">add</span>Add link
          </button>
        ) : (
          <div className="col-span-3 text-xs text-muted-foreground">Sign in to add your own links.</div>
        )}
      </div>
      {adding && (
        <div className="mt-2 space-y-2 rounded-kipita border border-border bg-card p-3">
          <input aria-label="Link name" placeholder="Name" value={title} onChange={e => setTitle(e.target.value)} className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm" />
          <input aria-label="Web address" placeholder="example.com" value={url} onChange={e => setUrl(e.target.value)} className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm" />
          {err && <div className="text-xs text-kipita-red">{err}</div>}
          <div className="flex gap-2">
            <button onClick={add} className="flex-1 rounded bg-kipita-red px-2 py-1.5 text-sm font-semibold text-white">Save</button>
            <button onClick={() => { setAdding(false); setErr(''); }} className="flex-1 rounded border border-border px-2 py-1.5 text-sm">Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}
