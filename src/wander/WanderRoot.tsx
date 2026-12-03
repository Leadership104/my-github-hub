import { useCallback, useEffect, useMemo, useState } from 'react';
import { ToastHost } from '@/lib/toast';
import { NavCtx, type Route } from './ui';
import PlacesScreen from './screens/PlacesScreen';
import PlaceDetailScreen from './screens/PlaceDetailScreen';
import AdvisoryScreen from './screens/AdvisoryScreen';
import TravelScreen from './screens/TravelScreen';
import PerksScreen from './screens/PerksScreen';
import PlannerScreen from './screens/PlannerScreen';
import TripScreen from './screens/TripScreen';
import GroupsScreen from './screens/GroupsScreen';
import GroupScreen from './screens/GroupScreen';
import ProfileScreen from './screens/ProfileScreen';
import AuthPage from '@/auth/AuthScreen';
import BusinessScreen from '@/screens/BusinessScreen';
import { useAuth } from '@/auth/useAuth';
import { clearAccountCache } from './api';

/** Kipita Wander Guide interface. Shares the app's sign-in session and account data. */
export default function WanderRoot({ embedded = false, initial = 'places' }: { embedded?: boolean; initial?: 'places' | 'groups' }) {
  const { user } = useAuth();
  useEffect(() => { clearAccountCache(); }, [user?.id]);
  const [stack, setStack] = useState<Route[]>([{ name: initial }]);
  const route = stack[stack.length - 1];
  const go = useCallback((r: Route) => { setStack((s) => [...s.slice(-20), r]); window.scrollTo(0, 0); }, []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const nav = useMemo(() => ({ route, go, back, embedded }), [route, go, back, embedded]);
  useEffect(() => {
    if (embedded) return;
    document.documentElement.classList.add('wander-root');
    return () => document.documentElement.classList.remove('wander-root');
  }, [embedded]);
  let page;
  switch (route.name) {
    case 'place': page = <PlaceDetailScreen id={route.id} />; break;
    case 'advisory': page = <AdvisoryScreen />; break;
    case 'travel': page = <TravelScreen />; break;
    case 'perks': page = <PerksScreen />; break;
    case 'planner': page = <PlannerScreen />; break;
    case 'trip': page = <TripScreen id={route.id} />; break;
    case 'groups': page = <GroupsScreen />; break;
    case 'group': page = <GroupScreen id={route.id} />; break;
    case 'profile': page = <ProfileScreen />; break;
    case 'business': page = <div className="h-dvh"><BusinessScreen onBack={back} /></div>; break;
    case 'auth': page = <div className="h-dvh"><button onClick={back} className="absolute left-4 top-4 z-50 text-primary">← Back</button><AuthPage /></div>; break;
    default: page = <PlacesScreen />;
  }
  return <NavCtx.Provider value={nav}><div className={embedded ? 'h-full overflow-y-auto' : undefined}>{page}</div><ToastHost /></NavCtx.Provider>;
}
