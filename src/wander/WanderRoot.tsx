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
import AuthPage from './screens/AuthPage';

/** Kipita Wander Guide interface. Shares the app's sign-in session and account data. */
export default function WanderRoot() {
  const [stack, setStack] = useState<Route[]>([{ name: 'places' }]);
  const route = stack[stack.length - 1];
  const go = useCallback((r: Route) => { setStack((s) => [...s.slice(-20), r]); window.scrollTo(0, 0); }, []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const nav = useMemo(() => ({ route, go, back }), [route, go, back]);
  useEffect(() => {
    document.documentElement.classList.add('wander-root');
    return () => document.documentElement.classList.remove('wander-root');
  }, []);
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
    case 'auth': page = <AuthPage />; break;
    default: page = <PlacesScreen />;
  }
  return <NavCtx.Provider value={nav}><div key={JSON.stringify(route)}>{page}</div><ToastHost /></NavCtx.Provider>;
}
