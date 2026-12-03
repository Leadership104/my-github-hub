import { useState } from 'react';
import { ArrowLeft, ChevronDown, LoaderCircle } from 'lucide-react';
import { Button, Modal } from '../ui';
import { useAsync, wander } from '../api';
import { advisories, advisoryParagraphs } from '../data';

export const cautionLabel = ['Use Caution', 'Increased Caution', 'Reconsider Travel', 'Do Not Travel'];
const cautionText = [
  'Risk is noticeable. Avoid certain areas and move carefully.',
  'Risk is elevated. Stay alert and avoid higher-risk areas, especially at night.',
  'Serious risks are present. Reconsider whether you need to travel.',
  'Risk is extreme. Do not travel here.',
];
type Report = { report: null | { title: string; level: number | null; updated: string | null; sections: { title: string; content: string }[] }; error: string | null };
type Crime = { stats: null | { year: number; rows: { label: string; state: number | null; national: number | null }[] } };

export function AdvisoryDialog({ open, onClose, city, country, countryCode, state }: { open: boolean; onClose: () => void; city?: string; country?: string; countryCode?: string; state?: string }) {
  const [details, setDetails] = useState(false);
  const [openSec, setOpenSec] = useState<number | null>(null);
  const report = useAsync<Report>(open && countryCode ? `adv:${countryCode}` : null, () => wander('advisory', { country: countryCode }));
  const crime = useAsync<Crime>(open && countryCode === 'US' && state ? `crime:${state}` : null, () => wander('crime', { state }));
  const a = advisories.find((x) => x.code === countryCode);
  const official = report.data?.report?.level;
  const level = official ? official - 1 : a?.level ?? 0;
  const close = () => { setDetails(false); onClose(); };
  return (
    <Modal open={open} onClose={close} full={details} title={details ? undefined : 'Travel Advisory'}>
      {details ? <div className="min-w-0">
        <div className="sticky top-0 z-10 bg-w-bar px-4 py-4 text-w-bar-fg">
          <div className="mx-auto flex max-w-3xl items-center gap-3 pr-8"><button onClick={() => setDetails(false)} className="flex items-center gap-1"><ArrowLeft className="h-5 w-5" />Back</button><p className="font-semibold">Travel Advisory Details</p></div>
        </div>
        <div className="mx-auto max-w-3xl px-4 py-5">
          <h2 className="font-display text-xl font-bold">{[city, country].filter(Boolean).join(', ') || 'Your location'}</h2>
          {report.loading && !report.data && <p role="status" className="mt-4 flex items-center gap-2 text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Loading advisory…</p>}
          {report.data?.report && <>
            <p className="mt-2 font-semibold">{report.data.report.title}</p>
            {report.data.report.updated && <p className="mt-1 text-xs text-muted-foreground">Last updated: {new Date(report.data.report.updated).toLocaleDateString()}</p>}
            <div className="mt-5 space-y-3">
              {report.data.report.sections.map((s, i) => (
                <div key={i} className="overflow-hidden rounded-xl border border-border">
                  <button onClick={() => setOpenSec(openSec === i ? null : i)} className="flex w-full items-center justify-between gap-3 bg-muted px-4 py-3 text-left font-medium">{s.title}<ChevronDown className={`h-4 w-4 shrink-0 transition ${openSec === i ? 'rotate-180' : ''}`} /></button>
                  {openSec === i && <div className="space-y-3 px-4 py-4 leading-7">{advisoryParagraphs(s.content).map((p, j) => <p key={j}>{p}</p>)}</div>}
                </div>
              ))}
            </div>
          </>}
          {(report.error || report.data?.error) && <div role="alert" className="mt-5 space-y-3">
            <p className="text-muted-foreground">{report.data?.error ?? 'The detailed advisory could not be loaded. Please try again.'}</p>
            {!report.data?.error && <Button variant="outline" onClick={() => report.refetch()}>Try again</Button>}
          </div>}
        </div>
      </div> : <div className="space-y-4">
        <div className="rounded-md border border-border bg-muted p-5">
          <p className="font-display text-xl font-bold">{city ?? country ?? 'Your area'}</p>
          <p className="mt-2 text-lg">{cautionLabel[level]}</p>
          <p className="mt-1 text-muted-foreground">{cautionText[level]}</p>
          {a && <div className="mt-4 space-y-2 text-muted-foreground"><p><b>Crime</b>: {a.crime}</p><p><b>Health risk</b>: {a.health}</p></div>}
          {countryCode === 'US' && crime.data?.stats && <div className="mt-4">
            <p className="font-semibold">Crime per 100,000 people ({state}, {crime.data.stats.year})</p>
            <ul className="mt-2 space-y-1 text-sm">{crime.data.stats.rows.map((r) => <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><span>{r.label}</span><span className="text-muted-foreground">{r.state ?? '—'}{r.national !== null && ` · U.S. ${r.national}`}</span></li>)}</ul>
          </div>}
        </div>
        <div className="rounded-md border border-border bg-muted p-5"><p className="font-display text-xl font-bold">{a?.name ?? country ?? 'Country'}</p><p className="mt-2 text-lg text-muted-foreground">{cautionLabel[level]}</p></div>
        <div className="text-center"><button onClick={() => setDetails(true)} className="rounded-md bg-foreground px-10 py-3 text-lg text-background">READ MORE</button></div>
      </div>}
    </Modal>
  );
}
