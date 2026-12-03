import { useState } from 'react';
import { AppShell, Modal } from '../ui';
import { perks } from '../data';
export default function PerksScreen() {
  const [sel, setSel] = useState<(typeof perks)[number] | null>(null);
  return (
    <AppShell title="Perks">
      <h2 className="font-display text-2xl font-bold">KIPITA Perks</h2>
      <div className="mt-4 space-y-5">{perks.map((p) => <button key={p.name} onClick={() => setSel(p)} className="flex h-64 w-full flex-col items-center justify-center rounded-md border border-border bg-card"><img src={p.image} alt={p.name} className="h-20 w-44 object-contain" /><span className="mt-3 font-display text-lg font-bold">Details</span></button>)}</div>
      <Modal open={!!sel} onClose={() => setSel(null)}>
        {sel && <div className="space-y-3 text-center"><img src={sel.image} alt="" className="mx-auto h-16 w-40 object-contain" /><h2 className="font-display text-xl font-bold">{sel.name}</h2><p className="text-left text-sm text-muted-foreground">{sel.description}</p><a href={sel.link} target="_blank" rel="noreferrer" className="block rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground">Get started with {sel.name}</a></div>}
      </Modal>
    </AppShell>
  );
}
