import type { Trip } from '@/types';
import type { Database, Json } from '@/integrations/supabase/types';
type Row = Database['public']['Tables']['trips']['Row'];
export function tripFromRow(row: Row): Trip {
  const payload = row.trip_data as unknown as Partial<Trip> | null;
  return { country: '', emoji: '✈️', status: 'upcoming', items: [], bookings: [], ...payload,
    id: row.id, dest: row.destination || row.title, title: row.title, groupId: row.group_id || undefined,
    ownerId: row.user_id, start: row.start_date || '', end: row.end_date || '', notes: row.notes || '' };
}
export function tripToRow(trip: Trip, userId: string) {
  return { id: trip.id, user_id: trip.ownerId || userId, title: trip.title || trip.dest,
    destination: trip.dest, start_date: trip.start || null, end_date: trip.end || null,
    notes: trip.notes, group_id: trip.groupId || null, trip_data: trip as unknown as Json };
}
export function normalizeTripIds(trips: Trip[]): Trip[] {
  return trips.map(t => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(t.id) ? t : { ...t, id: crypto.randomUUID() });
}
