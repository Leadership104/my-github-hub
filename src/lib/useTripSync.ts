import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { normalizeTripIds, tripFromRow, tripToRow } from './sharedTrips';
import { notify } from './toast';
import type { Trip } from '@/types';

/** App owns the state; signed-in rows and a scoped device cache store the same complete trips. */
export function useTripSync(userId: string | undefined, trips: Trip[], setTrips: (trips: Trip[]) => void) {
  const [ready, setReady] = useState(false);
  const previous = useRef<Map<string, Trip>>(new Map());
  const latest = useRef(trips); latest.current = trips;
  const queue = useRef(Promise.resolve());
  const hydratedUser = useRef<string | undefined | null>(null);
  const uid = useRef(userId); uid.current = userId;
  const key = userId ? `kip_trips_account_${userId}` : 'kip_trips_guest';
  useEffect(() => {
    let active = true; hydratedUser.current = null; setReady(false);
    const load = async () => {
      if (!userId) {
        const owner = localStorage.getItem('kip_trips_owner');
        const cached = localStorage.getItem(key) || (!owner ? localStorage.getItem('kip_trips') : null);
        let list: Trip[] = []; try { list = cached ? JSON.parse(cached) : []; } catch { /* corrupt cache */ }
        if (active) { previous.current.clear(); hydratedUser.current = undefined; setTrips(list); setReady(true); localStorage.setItem('kip_trips', JSON.stringify(list)); localStorage.removeItem('kip_trips_owner'); }
        return;
      }
      const { data, error } = await supabase.from('trips').select('*').order('created_at', { ascending: false });
      if (!active) return;
      if (error) { notify('Your saved trips could not be loaded. Please try again.'); return; }
      const rows = (data || []).map(tripFromRow);
      // Preserve device trips on the first sign-in, never import another account's cache.
      const owner = localStorage.getItem('kip_trips_owner');
      let local: Trip[] = [];
      try { local = JSON.parse(localStorage.getItem(key) || (owner === userId || !owner ? localStorage.getItem('kip_trips') || '[]' : '[]')); } catch { /* corrupt cache */ }
      const merged = [...rows, ...normalizeTripIds(local.filter(t => !t.isSample && t.id !== '1' && t.id !== '2' && !rows.some(r => r.id === t.id)))];
      previous.current = new Map(rows.map(t => [t.id, t]));
      hydratedUser.current = userId; setTrips(merged); latest.current = merged;
      localStorage.setItem('kip_trips_owner', userId);
      localStorage.setItem(key, JSON.stringify(merged)); localStorage.setItem('kip_trips', JSON.stringify(merged));
      setReady(true);
    };
    load();
    return () => { active = false; };
  }, [userId]);

  const sync = useCallback(async () => {
    if (!userId || !ready || hydratedUser.current !== userId) return;
    const current = normalizeTripIds(latest.current);
    const changed = current.filter(t => JSON.stringify(t) !== JSON.stringify(previous.current.get(t.id)));
    for (const t of changed) {
      if (uid.current !== userId) return;
      const { error } = await supabase.from('trips').upsert(tripToRow(t, userId));
      if (error) throw error;
      previous.current.set(t.id, t);
    }
    for (const [id, t] of previous.current) {
      if (uid.current !== userId) return;
      if (current.some(c => c.id === id) || t.ownerId && t.ownerId !== userId) continue;
      const { error } = await supabase.from('trips').delete().eq('id', id).eq('user_id', userId);
      if (error) throw error;
      previous.current.delete(id);
    }
  }, [userId, ready]);
  const flush = useCallback(() => {
    queue.current = queue.current.catch(() => {}).then(sync);
    return queue.current;
  }, [sync]);
  useEffect(() => {
    if (!ready || hydratedUser.current !== userId) return;
    localStorage.setItem(key, JSON.stringify(trips));
    if (userId) localStorage.setItem('kip_trips_owner', userId);
    flush().catch(() => notify('Trips are saved on this device, but could not sync to your account.'));
  }, [trips, ready, flush]);
  return { ready, flush };
}
