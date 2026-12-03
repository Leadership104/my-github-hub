import { createContext, useContext } from 'react';
import type { LocationState } from '@/hooks';
import type { Trip } from '@/types';
export const SharedAppContext = createContext<{
  location: LocationState;
  updateLocation: (location: LocationState) => void;
  trips: Trip[];
  saveTrips: (trips: Trip[]) => void;
  syncTrips: () => Promise<void>;
  tripsReady: boolean;
} | null>(null);
export function useSharedApp() {
  const context = useContext(SharedAppContext);
  if (!context) throw new Error('Shared app context is missing');
  return context;
}
