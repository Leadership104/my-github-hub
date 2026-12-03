/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { tripFromRow, tripToRow } from './sharedTrips';
import type { Trip } from '@/types';
const id = 'fa2e0897-2c47-4b44-8a97-8f04b4e4fdcd';
const user = '057d6745-2222-4322-a333-44994d389994';
const trip: Trip = { id, dest: 'Bali', country: 'Indonesia', emoji: '🌴', start: '2027-03-01', end: '2027-03-07', notes: 'Surf', status: 'upcoming', items: [{id:'activity-1',day:2,time:'18:00',title:'Sunset at Echo Beach',done:false}], bookings:[{id:'booking-1',type:'hotel',provider:'Hotels.com',name:'Villa',confirmationCode:'KEEP-123',bookedAt:1}] };
describe('two interfaces share trip data',()=>{
  test('round trip preserves full itinerary and booking details',()=>{
    const row={...tripToRow(trip,user),created_at:'2026-12-03T00:00:00Z'};
    const restored=tripFromRow(row);
    expect(restored.items[0].title).toBe('Sunset at Echo Beach');
    expect(restored.bookings?.[0].confirmationCode).toBe('KEEP-123');
    expect(restored.dest).toBe('Bali');
    expect(restored.ownerId).toBe(user);
  });
  test('edited common fields override stored payload without losing bookings',()=>{
    const row={...tripToRow(trip,user),created_at:'2026-12-03T00:00:00Z',destination:'Paris',notes:'Updated plan'};
    const restored=tripFromRow(row);
    expect(restored.dest).toBe('Paris');
    expect(restored.notes).toBe('Updated plan');
    expect(restored.bookings?.[0].confirmationCode).toBe('KEEP-123');
  });
});
