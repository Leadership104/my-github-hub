import { setInterface } from '@/lib/interfacePref';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { MapPin, Search, User, Smartphone, Globe, CalendarDays, Users, UserCircle, LogOut, X, ChevronLeft } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import { notify } from '@/lib/toast';
import { useSharedApp } from '@/lib/sharedApp';
import { formatTemperature, useTemperatureUnit } from '@/lib/temperatureUnit';
import { supabase } from '@/integrations/supabase/client';
import LocationSafetyBar from '@/components/LocationSafetyBar';
import { geocodeAddress, requestExactLocation, resolveLocation, useConditions, weatherEmoji } from './api';
import { WeatherDialog } from './screens/WeatherDialog';
import { AdvisoryDialog } from './screens/AdvisoryDialog';

export type Route =
  | { name: 'places' } | { name: 'advisory' } | { name: 'travel' } | { name: 'perks' }
  | { name: 'place'; id: string } | { name: 'planner' } | { name: 'trip'; id: string }
  | { name: 'groups' } | { name: 'group'; id: string } | { name: 'profile' } | { name: 'auth' } | { name: 'business' };

export const NavCtx = createContext<{ route: Route; go: (r: Route) => void; back: () => void; embedded?: boolean }>({ route: { name: 'places' }, go: () => {}, back: () => {} });
export const useNav = () => useContext(NavCtx);
export const toast = { success: notify, error: notify };

const tabs = [
  { to: 'places', label: 'Places', Icon: MapPin, bg: 'bg-w-places', match: ['places', 'place'] },
  { to: 'advisory', label: 'Advisory', Icon: Search, bg: 'bg-w-advisory', match: ['advisory'] },
  { to: 'travel', label: 'Book Travel', Icon: User, bg: 'bg-w-places', match: ['travel'] },
  { to: 'perks', label: 'Perks', Icon: Smartphone, bg: 'bg-w-perks', match: ['perks'] },
] as const;

export function Button({ variant = 'primary', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'ghost' }) {
  const v = variant === 'primary' ? 'bg-primary text-primary-foreground hover:opacity-90' : variant === 'outline' ? 'border border-border bg-card hover:bg-muted' : 'hover:bg-muted';
  return <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${v} ${className}`} />;
}
export function Input({ className = '', ...p }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`h-10 w-full rounded-md border border-border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-primary/40 ${className}`} />;
}
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-primary' : 'bg-border'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}
export function Modal({ open, onClose, title, children, full }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; full?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-0 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className={`relative overflow-y-auto bg-card ${full ? 'h-full w-full' : 'max-h-[90vh] w-full max-w-lg rounded-lg p-5 m-3'}`}>
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-20 rounded p-1 hover:bg-muted"><X className="h-5 w-5" /></button>
        {title && <h2 className="mb-4 pr-8 font-display text-2xl font-bold">{title}</h2>}
        {children}
      </div>
    </div>
  );
}

function LocationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const { location, updateLocation } = useSharedApp();
  const { user } = useAuth();
  const [saved, setSaved] = useState<{ id: string; name: string; full_address: string | null; country_code: string | null; lat: number; lng: number }[]>([]);
  useEffect(() => { if (open && user) supabase.from('saved_locations').select('*').order('created_at', { ascending: false }).then(({data}) => setSaved(data || [])); }, [open, user]);
  if (!open) return null;
  const submit = async () => {
    setBusy(true);
    try {
      const r = await geocodeAddress(q);
      if (!r) { toast.error("We couldn't find that area."); return; }
      updateLocation(await resolveLocation({ lat: r.lat, lng: r.lng })); toast.success(`Location set to ${r.label}`); onClose(); setQ('');
    } catch { toast.error("Couldn't change location right now."); } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/50" onClick={onClose}>
      <div className="h-full w-[82%] max-w-md bg-card p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <button onClick={onClose} aria-label="Back"><ChevronLeft className="h-6 w-6" /></button>
          <h2 className="font-display text-2xl font-bold">Location</h2>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 1) submit(); }} className="mt-6">
          <input value={q} onChange={(e) => setQ(e.target.value)} disabled={busy} placeholder={busy ? 'Searching…' : 'Search Area'} className="h-12 w-full rounded-md border border-border px-4 outline-none" />
        </form>
        {user && <div className="mt-4 space-y-2"><Button variant="outline" onClick={async () => { const {error} = await supabase.from('saved_locations').insert({user_id:user.id,name:location.name,full_address:location.fullAddress,country_code:location.countryCode,lat:location.lat,lng:location.lng}); if(error) return toast.error(error.message); const {data}=await supabase.from('saved_locations').select('*').order('created_at',{ascending:false});setSaved(data||[]);toast.success('Location saved'); }}>Save current location</Button>{saved.map(l => <Button key={l.id} variant="ghost" className="w-full justify-start text-left" onClick={()=>{updateLocation({lat:l.lat,lng:l.lng,name:l.name,fullAddress:l.full_address||undefined,countryCode:l.country_code||undefined});onClose();}}>{l.name}</Button>)}</div>}
        <p className="mt-6 text-center text-muted-foreground">OR</p>
        <p className="mt-4 text-muted-foreground">Quick Location</p>
        <button disabled={busy} onClick={async () => {
          setBusy(true);
          try { updateLocation(await resolveLocation(await requestExactLocation())); onClose(); toast.success('Using your exact location'); }
          catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
        }} className="mt-3 h-12 w-full rounded-md bg-primary text-lg text-primary-foreground disabled:opacity-60">{busy ? 'Locating…' : 'Use My Current Location'}</button>
      </div>
    </div>
  );
}

export function AppShell({ title, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const { route, go, embedded } = useNav();
  const { user, profile, signOut } = useAuth();
  const { data } = useConditions();
  const [temperatureUnit] = useTemperatureUnit();
  const [menu, setMenu] = useState(false);
  const [loc, setLoc] = useState(false);
  const [wx, setWx] = useState(false);
  const [adv, setAdv] = useState(false);
  const active = tabs.find((t) => (t.match as readonly string[]).includes(route.name));
  const isTab = tabs.some((t) => t.to === route.name);
  const name = profile?.display_name || user?.email?.split('@')[0] || 'Guest';
  const cc = data?.countryCode;
  const { location } = useSharedApp();
  const item = (Icon: typeof UserCircle, label: string, fn: () => void) => (
    <button onClick={() => { setMenu(false); fn(); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"><Icon className="h-4 w-4" />{label}</button>
  );
  if (embedded) return <main className="p-4"><h2 className="mb-4 text-xl font-bold">{title}</h2>{children}</main>;
  return (
    <div className="min-h-screen bg-background pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-10">
        <div className="bg-muted">
          <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center px-4 py-3">
            <div className="relative order-2 col-start-2 row-start-1 min-w-0 sm:order-3 sm:col-auto sm:row-auto">
              <button aria-label="Profile & settings" onClick={() => setMenu(!menu)} className="flex min-w-0 items-center gap-2 outline-none sm:gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-semibold text-primary-foreground ${active?.bg ?? 'bg-w-places'}`}>{name[0]?.toUpperCase()}</span>
                
              </button>
              {menu && <>
                <div className="fixed inset-0 z-20" onClick={() => setMenu(false)} />
                <div className="absolute right-0 top-12 z-30 w-52 overflow-hidden rounded-md border border-border bg-card py-1 shadow-card">
                  {item(UserCircle, 'Profile & settings', () => go({ name: 'profile' }))}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span>Classic</span><Switch label="Classic" checked onChange={(v) => { if (!v) { setMenu(false); setInterface('classic'); } }} /></div>
                  {item(CalendarDays, 'Trip planner', () => go({ name: 'planner' }))}
                  {item(Users, 'Groups', () => go({ name: 'groups' }))}
                  {user ? item(LogOut, 'Sign out', async () => { await signOut(); go({ name: 'places' }); }) : item(LogOut, 'Sign in', () => go({ name: 'auth' }))}
                </div>
              </>}
            </div>
            <span className="order-1 min-w-0 self-center font-display text-base font-bold leading-6 [overflow-wrap:anywhere]">Hi! {name}</span>
            <div className="order-3 col-span-2 flex min-w-0 flex-wrap items-center justify-between gap-3 sm:order-2 sm:col-span-1 sm:justify-start">
              {data?.weather && (
                <button onClick={() => setWx(true)} aria-label="Weather" className="flex items-center gap-1 text-sm font-semibold text-card-foreground">
                  <span className="text-xl">{weatherEmoji(data.weather.code)}</span>{formatTemperature(data.weather.temp, temperatureUnit)}
                </button>
              )}
              <button onClick={() => setLoc(true)} className="flex items-center gap-1.5 text-left text-sm font-semibold leading-5 text-card-foreground">
                <Globe className="h-6 w-6 shrink-0" /><span>Change<br />Location</span>
              </button>
            </div>
          </div>
        </div>
        <LocationSafetyBar locationName={location.name} fullAddress={location.fullAddress} countryCode={location.countryCode} lat={location.lat} lng={location.lng} onTap={() => setAdv(true)} />
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-4">
        {!isTab && <h1 className="mb-3 font-display text-2xl font-bold leading-8 [overflow-wrap:anywhere]">{title}</h1>}
        {children}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {tabs.map((t) => {
            const on = t === active;
            return (
              <button key={t.to} onClick={() => go({ name: t.to } as Route)}
                className={`flex min-w-0 flex-col items-center gap-1 px-1 py-2.5 text-center text-xs font-medium leading-5 ${on ? `${t.bg} text-primary-foreground` : 'text-foreground'}`}>
                <t.Icon className="h-6 w-6" />{t.label}
              </button>
            );
          })}
        </div>
      </nav>
      <LocationSheet open={loc} onClose={() => setLoc(false)} />
      <WeatherDialog open={wx} onClose={() => setWx(false)} data={data} />
      <AdvisoryDialog open={adv} onClose={() => setAdv(false)} city={data?.city} country={data?.country} countryCode={cc} state={data?.state} />
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg bg-card p-4 shadow-card ${className}`}>{children}</div>;
}
export function Tile({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) {
  const cls = 'flex min-h-32 min-w-0 flex-col items-center justify-center gap-2 rounded-xl border-2 border-border bg-card p-3 text-center font-display text-base font-bold leading-6 sm:text-lg sm:leading-7 text-card-foreground shadow-card transition hover:-translate-y-0.5 [overflow-wrap:anywhere]';
  return href ? <a href={href} target="_blank" rel="noreferrer" className={cls}>{children}</a> : <button type="button" onClick={onClick} className={cls}>{children}</button>;
}

/** Shown on pages that store account data (trips, groups) when nobody is signed in. */
export function SignInNeeded({ what }: { what: string }) {
  const { go } = useNav();
  return <Card><p className="font-semibold">Sign in to use {what}</p><p className="mt-1 text-sm text-muted-foreground">Your {what} are saved to your Kipita account and shared across both looks of the app.</p><Button className="mt-3" onClick={() => go({ name: 'auth' })}>Sign in</Button></Card>;
}
