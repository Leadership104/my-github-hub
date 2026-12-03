import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import { useSharedApp } from '@/lib/sharedApp';
import type { Trip } from '@/types';
import { AppShell, Button, Card, Input, toast, useNav } from '../ui';
export default function TripScreen({ id }: { id: string }) {
  const { user } = useAuth();
  const { trips, saveTrips, tripsReady } = useSharedApp();
  const { go } = useNav();
  const [item, setItem] = useState({ day: '', time: '', title: '', place: '' });
  const [editing, setEditing] = useState(false);
  const trip = trips.find(t => t.id === id);
  if (!tripsReady) return <AppShell title="Trip"><p>Loading…</p></AppShell>;
  if (!trip) return <AppShell title="Trip"><p>Trip not found.</p></AppShell>;
  const update = (patch: Partial<Trip>) => saveTrips(trips.map(t => t.id === id ? {...t,...patch} : t));
  const items = trip.items;
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const day = item.day && trip.start ? Math.round((Date.parse(item.day)-Date.parse(trip.start))/86400000)+1 : 1;
    update({items:[...items,{id:crypto.randomUUID(),day:Math.max(1,day),time:item.time,title:item.title.trim(),place:item.place || undefined,done:false}]});
    setItem({...item,time:'',title:'',place:''});
  };
  const days = Array.from(new Set(items.map(i => i.day))).sort((a,b)=>a-b);
  return <AppShell title={trip.title || trip.dest}>
    <Button variant="ghost" onClick={()=>go({name:'planner'})} className="mb-2 px-0 text-primary">← All trips</Button>
    <p className="mb-3 text-sm text-muted-foreground">{trip.dest} · {trip.start} → {trip.end}</p>
    <Button variant="outline" className="mb-4" onClick={()=>setEditing(!editing)}>Edit trip details</Button>
    {editing && <Card className="mb-4 space-y-2"><Input aria-label="Trip name" value={trip.title || trip.dest} onChange={e=>update({title:e.target.value})}/><Input aria-label="Destination" value={trip.dest} onChange={e=>update({dest:e.target.value})}/><Input type="date" aria-label="Start date" value={trip.start} onChange={e=>update({start:e.target.value})}/><Input type="date" aria-label="End date" min={trip.start || undefined} value={trip.end} onChange={e=>update({end:e.target.value})}/><Button onClick={()=>setEditing(false)}>Done</Button></Card>}
    <Card><form onSubmit={add} className="grid gap-2 sm:grid-cols-4">
      <Input type="date" aria-label="Day" min={trip.start || undefined} max={trip.end || undefined} value={item.day} onChange={e=>setItem({...item,day:e.target.value})}/>
      <Input type="time" aria-label="Time" value={item.time} onChange={e=>setItem({...item,time:e.target.value})}/>
      <Input required placeholder="Activity" value={item.title} onChange={e=>setItem({...item,title:e.target.value})}/>
      <Input placeholder="Place" value={item.place} onChange={e=>setItem({...item,place:e.target.value})}/>
      <Button className="sm:col-span-4">Add to plan</Button>
    </form></Card>
    {!items.length && <p className="mt-4 text-sm text-muted-foreground">Nothing planned yet — add your first activity.</p>}
    {days.map(day=><section key={day} className="mt-5"><h2 className="font-display text-lg font-semibold">Day {day}</h2><div className="mt-2 space-y-2">{items.filter(i=>i.day===day).map(i=><div key={i.id} className="flex items-center gap-3 rounded-lg bg-card p-3 shadow-card">
      <input type="checkbox" aria-label={`Complete ${i.title}`} checked={i.done} onChange={e=>update({items:items.map(x=>x.id===i.id?{...x,done:e.target.checked}:x)})}/>
      <div className={`min-w-0 flex-1 ${i.done?'line-through opacity-60':''}`}><p className="text-sm font-medium">{i.time} · {i.title}</p>{i.place && <p className="text-xs text-muted-foreground">{i.place}</p>}</div>
      <Button variant="ghost" onClick={()=>update({items:items.filter(x=>x.id!==i.id)})} aria-label="Remove"><Trash2 className="h-4 w-4"/></Button>
    </div>)}</div></section>)}
    <Card className="mt-5"><p className="mb-2 font-semibold">Notes</p><textarea key={trip.id} defaultValue={trip.notes} onBlur={e=>{if(e.target.value!==trip.notes){update({notes:e.target.value});toast.success('Notes saved');}}} placeholder="Packing list, confirmation numbers…" className="min-h-24 w-full rounded-md border border-border bg-card p-3 text-sm"/></Card>
    {(!trip.ownerId || trip.ownerId===user?.id) && <Button variant="ghost" className="mt-4 text-w-danger" onClick={()=>{if(confirm('Delete this trip?')){saveTrips(trips.filter(t=>t.id!==id));go({name:'planner'});}}}>Delete trip</Button>}
  </AppShell>;
}
