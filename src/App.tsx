import { useState, useRef, useEffect, useCallback, lazy, Suspense } from 'react';
import { ToastHost } from './lib/toast';
import { getInterface, INTERFACE_EVENT, setInterface } from './lib/interfacePref';
import { SharedAppContext } from './lib/sharedApp';
import { normalizeTripIds } from './lib/sharedTrips';
import { useTripSync } from './lib/useTripSync';
import { Switch } from './wander/ui';
import { useTemperatureUnit } from './lib/temperatureUnit';
const WanderRoot = lazy(() => import('./wander/WanderRoot'));
import { useI18n, SUPPORTED_LANGUAGES, type LangCode } from './i18n';
import { useLocation, useWeather, useCryptoPrices, useMetalPrices, useBTCMerchants, useTravelSafety, preciseReverseGeocode } from './hooks';
import type { ForecastDay } from './hooks';
import type { Trip, Booking } from './types';
import type { TabId } from './types';
import type { LocationState } from './hooks';
import kipitaSplash from './assets/kipita-splash.jpeg';
import kipitaLogo from './assets/kipita-icon.png';
import { buildTrip } from './lib/tripPlanner';
// Primary screens — always in main bundle (nav tabs, hot path)
import HomeScreen from './screens/HomeScreen';
import OfflineMapsScreen from './screens/OfflineMapsScreen';
import { saveOfflineMapOrigin, clearOfflineMapUrl, OFFLINE_MAP_PARAM } from './lib/offlineMap';
import { cacheSavedLocations, readCachedSavedLocations } from './lib/savedLocationsCache';
import AIScreen from './screens/AIScreen';
import TripsScreen from './screens/TripsScreen';
import PlacesScreen from './screens/PlacesScreen';
import SafetyScreen from './screens/SafetyScreen';
// Secondary screens — lazy-loaded on first navigation (reduces initial bundle)
const MapsScreen     = lazy(() => import('./screens/MapsScreen'));
const WalletScreen   = lazy(() => import('./screens/WalletScreen'));
const ATMScreen      = lazy(() => import('./screens/ATMScreen'));
const PerksScreen    = lazy(() => import('./screens/PerksScreen'));
const FuelScreen     = lazy(() => import('./screens/FuelScreen'));
const BusinessScreen    = lazy(() => import('./screens/BusinessScreen'));
const RecreationScreen  = lazy(() => import('./screens/RecreationScreen'));
import OnboardingTour, { hasSeenTour, resetAllTours, type TourStep } from './components/OnboardingTour';
import LocationSafetyBar from './components/LocationSafetyBar';

import ErrorBoundary from './components/ErrorBoundary';
import { useAuth } from './auth/useAuth';

/** First-time tour steps per tab. Each tour runs once, persisted in localStorage. */
const TOURS: Record<string, TourStep[]> = {
  home: [
    { target: 'header-location', title: 'Set your location', tip: 'Tap here to switch cities — everything in the app (places, weather, safety, prices) follows this.' },
    { target: 'header-sos', title: 'Emergency SOS', tip: 'One-tap dial of local emergency numbers wherever you are.' },
    { target: 'home-essentials', title: 'Essentials grid', tip: 'Quick jumps to the things travelers need first: food, fuel, ATMs, medical, transit.' },
    { target: 'nav-ai', title: 'Know B4 You Go', tip: 'Your AI concierge — ask anything about your destination before or during your trip.' },
  ],
  ai: [
    { target: 'ai-quick-actions', title: 'Quick actions', tip: 'Tap a chip for an instant briefing on safety, money, food or transport.' },
    { target: 'ai-input', title: 'Ask anything', tip: 'Type a question — answers blend live data with your trip context.' },
  ],
  trips: [
    { target: 'trips-plan-cta', title: 'Plan a trip', tip: 'Start a new trip with arrival/departure dates and we\'ll seed your itinerary.' },
    { target: 'trips-ai-cta', title: 'AI itinerary', tip: 'Let Know B4 You Go build a day-by-day plan you can edit.' },
  ],
  places: [
    { target: 'places-grid', title: 'Browse by need', tip: 'Tap a tile to see live results from Google Places near you.' },
  ],
};


const NAV_ITEMS: { id: TabId; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'ai', label: 'AI', icon: 'auto_awesome' },
  { id: 'trips', label: 'Travel', icon: 'flight_takeoff' },
  { id: 'places', label: 'Places', icon: 'explore' },
];

const PRESET_LOCATIONS: LocationState[] = [
  { lat: 40.7128,  lng: -74.0060,  name: 'New York, NY, USA',     countryCode: 'US' },
  { lat: 34.0522,  lng: -118.2437, name: 'Los Angeles, CA, USA',  countryCode: 'US' },
  { lat: 41.8781,  lng: -87.6298,  name: 'Chicago, IL, USA',      countryCode: 'US' },
  { lat: 29.7604,  lng: -95.3698,  name: 'Houston, TX, USA',      countryCode: 'US' },
  { lat: 25.7617,  lng: -80.1918,  name: 'Miami, FL, USA',        countryCode: 'US' },
  { lat: 51.5074,  lng: -0.1278,   name: 'London, UK',            countryCode: 'GB' },
  { lat: 48.8566,  lng: 2.3522,    name: 'Paris, FR',             countryCode: 'FR' },
  { lat: 35.6762,  lng: 139.6503,  name: 'Tokyo, JP',             countryCode: 'JP' },
  { lat: 13.7563,  lng: 100.5018,  name: 'Bangkok, TH',           countryCode: 'TH' },
  { lat: 1.3521,   lng: 103.8198,  name: 'Singapore, SG',         countryCode: 'SG' },
  { lat: -33.8688, lng: 151.2093,  name: 'Sydney, AU',            countryCode: 'AU' },
  { lat: 19.4326,  lng: -99.1332,  name: 'Mexico City, MX',       countryCode: 'MX' },
];

const EMERGENCY_NUMBERS: { country: string; police: string; ambulance: string; fire: string }[] = [
  { country: '🇺🇸 USA', police: '911', ambulance: '911', fire: '911' },
  { country: '🇬🇧 UK', police: '999', ambulance: '999', fire: '999' },
  { country: '🇪🇺 EU', police: '112', ambulance: '112', fire: '112' },
  { country: '🇹🇭 Thailand', police: '191', ambulance: '1669', fire: '199' },
  { country: '🇯🇵 Japan', police: '110', ambulance: '119', fire: '119' },
  { country: '🇲🇽 Mexico', police: '911', ambulance: '911', fire: '911' },
  { country: '🇧🇷 Brazil', police: '190', ambulance: '192', fire: '193' },
  { country: '🇮🇩 Indonesia', police: '110', ambulance: '118', fire: '113' },
];

function loadTrips(): Trip[] {
  const saved = localStorage.getItem('kip_trips');
  if (saved) { try { const parsed = JSON.parse(saved); if (Array.isArray(parsed)) return parsed; } catch { /* recover an unreadable device cache */ } }
  const defaults: Trip[] = [
    { id: '1', dest: 'Tokyo', country: 'Japan', emoji: '🗼', start: '2026-04-10', end: '2026-04-17', notes: 'Visit Shibuya, Akihabara, try ramen!', isSample: true, status: 'upcoming', items: [
      { id: 'i1', day: 1, time: '10:00', title: 'Arrive Narita Airport', done: false },
      { id: 'i2', day: 1, time: '14:00', title: 'Check in Shinjuku hotel', done: false },
      { id: 'i3', day: 2, time: '09:00', title: 'Meiji Shrine visit', done: false },
    ], bookings: [
      { id: 'b1', type: 'flight', provider: 'Expedia', name: 'LAX → NRT (ANA)', flightNumber: 'NH105', departureTime: '2026-04-10 11:30', arrivalTime: '2026-04-11 15:30', confirmationCode: 'EXP-7842', affiliateUrl: 'https://expedia.com/affiliate/eA2cKky', bookedAt: Date.now() },
      { id: 'b2', type: 'hotel', provider: 'Hotels.com', name: 'Hotel Gracery Shinjuku', checkIn: '2026-04-11', checkOut: '2026-04-17', confirmationCode: 'HTL-3291', address: '1-19-1 Kabukicho, Shinjuku', affiliateUrl: 'https://www.hotels.com/affiliate/RrZ7bmg', bookedAt: Date.now() },
    ]},
    { id: '2', dest: 'Bali', country: 'Indonesia', emoji: '🌴', start: '2026-05-01', end: '2026-05-10', notes: 'Canggu coworking + surf', isSample: true, status: 'upcoming', items: [], bookings: [] },
  ];
  localStorage.setItem('kip_trips', JSON.stringify(defaults));
  return defaults;
}

export default function App() {
  
  const [tab, setTab] = useState<TabId>('home');
  const [screenHint, setScreenHint] = useState<string | undefined>();
  const prevTabRef = useRef<TabId>('home');
  const [trips, setTrips] = useState<Trip[]>(loadTrips);

  const saveTrips = useCallback((updated: Trip[]) => {
    updated = normalizeTripIds(updated);
    setTrips(updated);
    localStorage.setItem('kip_trips', JSON.stringify(updated));
  }, []);

  const handleCreateTrip = useCallback((dest: string, country: string, days: number) => {
    const start = new Date(); start.setDate(start.getDate() + 14);
    const t = buildTrip({ dest, country, days, startDate: start.toISOString().split('T')[0] });
    saveTrips([t, ...trips]);
    // Navigate directly to the new trip so the user sees the itinerary
    setTab('trips');
    setScreenHint(`view:${t.id}`);
  }, [trips, saveTrips]);

  const handleAddBooking = useCallback((tripId: string, booking: Booking) => {
    saveTrips(trips.map(t => t.id === tripId ? { ...t, bookings: [...(t.bookings || []), booking] } : t));
  }, [trips, saveTrips]);
  const [showProfile, setShowProfile] = useState(false);
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const { t, lang, setLang } = useI18n();
  const { user, profile, signOut, refreshProfile } = useAuth();
  const [showOfflineMap, setShowOfflineMap] = useState(false);
  useEffect(() => {
    const open = () => { setShowOfflineMap(true); const url = new URL(location.href); url.searchParams.set(OFFLINE_MAP_PARAM, '1'); history.replaceState(null, '', url); };
    window.addEventListener('kip-open-offline-map', open);
    return () => window.removeEventListener('kip-open-offline-map', open);
  }, []);
  const tripSync = useTripSync(user?.id, trips, setTrips);
  const [interfaceMode, setInterfaceMode] = useState(getInterface);
  useEffect(() => { const sync = () => setInterfaceMode(getInterface()); window.addEventListener(INTERFACE_EVENT, sync); return () => window.removeEventListener(INTERFACE_EVENT, sync); }, []);
  const NAV_LABELS: Partial<Record<TabId, string>> = {
    home: t('nav.home'), ai: t('nav.ai'), trips: t('nav.travel'), places: t('nav.places'),
  };
  const [showSOS, setShowSOS] = useState(false);
  const [splash, setSplash] = useState(true);

  // First-time onboarding tour: runs once per tab, persisted in localStorage.
  const [activeTour, setActiveTour] = useState<string | null>(null);
  useEffect(() => {
    if (splash) return;
    const steps = TOURS[tab];
    if (steps && steps.length > 0 && !hasSeenTour(tab)) {
      // Small delay so the screen has time to mount + measure
      const t = setTimeout(() => setActiveTour(tab), 350);
      return () => clearTimeout(t);
    }
    setActiveTour(null);
  }, [tab, splash]);

  // Stash the user's "home" (real/detected) location whenever a trip
  // temporarily overrides it (e.g. planning a Bali trip). When the user
  // navigates back to Home, we restore their actual location.
  const homeLocationRef = useRef<LocationState | null>(null);

  const switchTab = useCallback((t: TabId, hint?: string) => {
    prevTabRef.current = tab;
    if (t === 'home' && homeLocationRef.current) {
      updateLocation(homeLocationRef.current);
      homeLocationRef.current = null;
    }
    setTab(t);
    setScreenHint(hint);
  }, [tab]);

  const goBack = useCallback(() => {
    const target = prevTabRef.current || 'home';
    if (target === 'home' && homeLocationRef.current) {
      updateLocation(homeLocationRef.current);
      homeLocationRef.current = null;
    }
    setTab(target);
    prevTabRef.current = 'home';
    setScreenHint(undefined);
  }, []);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [locationSearch, setLocationSearch] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<LocationState[]>([]);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  type SavedLoc = { id: string; name: string; full_address: string | null; country_code: string | null; lat: number; lng: number };
  const [savedLocations, setSavedLocations] = useState<SavedLoc[]>([]);
  const loadSavedLocations = useCallback(async () => {
    if (!user) { setSavedLocations([]); return; }
    setSavedLocations(readCachedSavedLocations(user.id));
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.from('saved_locations').select('*').order('created_at', { ascending: false });
      if (error || !data) return;
      cacheSavedLocations(user.id, data as SavedLoc[]);
      setSavedLocations(data as SavedLoc[]);
    } catch { /* ignore */ }
  }, [user]);
  useEffect(() => { loadSavedLocations(); }, [loadSavedLocations]);

  const { lat, lng, name: locationName, fullAddress, countryCode, updateLocation } = useLocation();
  useEffect(() => { if (showOfflineMap) saveOfflineMapOrigin({ lat, lng, locationName }); }, [showOfflineMap, lat, lng, locationName]);
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  // VPN heuristic: compare IP-country vs GPS-country. Mismatch usually means VPN/proxy.
  const [vpnWarning, setVpnWarning] = useState<string | null>(null);
  const [vpnDismissed, setVpnDismissed] = useState(() => {
    try { return sessionStorage.getItem('kip_vpn_dismissed') === '1'; } catch { return false; }
  });
  useEffect(() => {
    if (!countryCode || vpnDismissed) return;
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch('https://ipapi.co/json/');
        if (!r.ok) return;
        const d = await r.json();
        const ipCountry = (d.country_code || d.country || '').toUpperCase();
        if (cancelled) return;
        if (ipCountry && ipCountry !== countryCode) {
          setVpnWarning(`VPN/proxy detected — your network is in ${ipCountry} but your location is set to ${countryCode}. Results may be inaccurate.`);
        } else {
          setVpnWarning(null);
        }
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [countryCode, vpnDismissed]);

  // Listen for location detection (no popup shown — location updates silently)
  useEffect(() => {
    const onDetected = (_e: Event) => { /* silent update */ };
    window.addEventListener('kip-location-detected', onDetected);
    return () => window.removeEventListener('kip-location-detected', onDetected);
  }, []);

  // Daily health check: verify core APIs every 24h, show banner if any fail.
  const [healthIssues, setHealthIssues] = useState<string[]>([]);
  const [healthDismissed, setHealthDismissed] = useState(false);
  const [showForecast, setShowForecast] = useState(false);
  useEffect(() => {
    const KEY = 'kip_health_last_v3';
    const DAY_MS = 24 * 60 * 60 * 1000;
    const run = async () => {
      const checks: { name: string; fn: () => Promise<boolean> }[] = [
        { name: 'Places', fn: async () => {
          const { supabase } = await import('@/integrations/supabase/client');
          const { data, error } = await supabase.functions.invoke('places-proxy', { body: { action: 'nearby', lat: 40.7128, lng: -74.006, type: 'restaurant', radius: 1500 } });
          return !error && Array.isArray(data);
        }},
        { name: 'AI Assistant', fn: async () => {
          const { supabase } = await import('@/integrations/supabase/client');
          const { data, error } = await supabase.functions.invoke('ai-chat', { body: { message: 'ping' } });
          return !error && !!data?.reply;
        }},
        { name: 'Weather', fn: async () => {
          const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=40.71&longitude=-74&current=temperature_2m');
          return r.ok;
        }},
        { name: 'Crypto prices', fn: async () => {
          const r = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd');
          return r.ok;
        }},
      ];
      const results = await Promise.all(checks.map(async c => {
        try { return { name: c.name, ok: await c.fn() }; }
        catch { return { name: c.name, ok: false }; }
      }));
      const failed = results.filter(r => !r.ok).map(r => r.name);
      try { localStorage.setItem(KEY, JSON.stringify({ ts: Date.now(), failed })); } catch {}
      setHealthIssues(failed);
      setHealthDismissed(false);
    };
    let last: { ts: number; failed: string[] } | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) last = JSON.parse(raw);
    } catch {}
    if (!last || Date.now() - last.ts > DAY_MS) {
      const t = setTimeout(run, 4000);
      return () => clearTimeout(t);
    } else {
      setHealthIssues(last.failed || []);
    }
  }, []);

  const [temperatureUnit, setTemperatureUnit] = useTemperatureUnit();
  const { forecast, ...weather } = useWeather(lat, lng, temperatureUnit);
  const prices = useCryptoPrices();
  const metals = useMetalPrices();
  const { merchants, loading: merchantsLoading } = useBTCMerchants(lat, lng);

  const btcPrice = prices.find(p => p.symbol === 'BTC')?.price || 0;

  const handleLocationSearch = useCallback((val: string) => {
    setLocationSearch(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (val.trim().length < 2) { setLocationSuggestions([]); return; }
    searchTimerRef.current = setTimeout(async () => {
      try {
        // Use addressdetails + extratags + namedetails so we can resolve
        // neighborhoods, suburbs, postal codes, hamlets — not just cities.
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(val)}&format=json&limit=8&addressdetails=1&extratags=1&namedetails=1&accept-language=en`;
        const r = await fetch(url, { headers: { 'Accept': 'application/json' } });
        const d = await r.json();
        setLocationSuggestions(d.map((item: any) => {
          const a = item.address || {};
          const cc = a.country_code?.toUpperCase() || '';
          const stateAbbr = a.ISO3166_2_lvl4?.split('-')[1] || '';
          const city = a.city || a.town || a.village || a.hamlet || a.municipality || a.county || '';
          const street = [a.house_number, a.road].filter(Boolean).join(' ');
          // Prefer street address when present (specific lookups like "10800 Gibson Blvd SE").
          const locality = street ||
            a.neighbourhood || a.suburb || a.quarter ||
            a.city_district || city ||
            item.namedetails?.name || item.display_name?.split(',')[0] || val;
          const region = cc === 'US'
            ? (stateAbbr || a.state || '')
            : (city || a.state || '');
          const postcode = a.postcode || '';
          const displayCountry = cc === 'US' ? 'USA' : cc;
          const parts: string[] = [locality];
          if (street && city && city !== locality) parts.push(city);
          if (region && region !== locality && !parts.includes(region)) parts.push(region);
          if (cc === 'US' && postcode) parts.push(postcode);
          else if (postcode && !region) parts.push(postcode);
          if (displayCountry) parts.push(displayCountry);
          return {
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon),
            name: parts.join(', '),
            fullAddress: item.display_name || val,
            countryCode: cc,
          };
        }));
      } catch { setLocationSuggestions([]); }
    }, 400);
  }, []);

  const selectLocation = useCallback((loc: LocationState) => {
    updateLocation(loc);
    setShowLocationPicker(false);
    setLocationSearch('');
    setLocationSuggestions([]);
  }, [updateLocation]);

  const saveCurrentLocation = useCallback(async () => {
    if (!user) { showToast('Sign in to save locations'); return; }
    if (!locationName || locationName === 'Detecting…') { showToast('No location to save'); return; }
    if (savedLocations.some(s => s.name === locationName)) { showToast('Already saved'); return; }
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.from('saved_locations').insert({
        user_id: user.id, name: locationName, full_address: fullAddress ?? null,
        country_code: countryCode ?? null, lat, lng,
      }).select().single();
      if (error) throw error;
      setSavedLocations(prev => [data as SavedLoc, ...prev]);
      showToast('⭐ Location saved');
    } catch { showToast('Could not save location'); }
  }, [user, locationName, fullAddress, countryCode, lat, lng, savedLocations, showToast]);

  const saveLocation = useCallback(async (loc: LocationState) => {
    if (!user) { showToast('Sign in to save locations'); return; }
    if (savedLocations.some(s => s.name === loc.name)) { showToast('Already saved'); return; }
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.from('saved_locations').insert({
        user_id: user.id, name: loc.name, full_address: loc.fullAddress ?? null,
        country_code: loc.countryCode ?? null, lat: loc.lat, lng: loc.lng,
      }).select().single();
      if (error) throw error;
      setSavedLocations(prev => [data as SavedLoc, ...prev]);
      showToast('⭐ Saved');
    } catch { showToast('Could not save'); }
  }, [user, savedLocations, showToast]);

  const deleteSavedLocation = useCallback(async (id: string) => {
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      await supabase.from('saved_locations').delete().eq('id', id);
      setSavedLocations(prev => prev.filter(s => s.id !== id));
      showToast('Removed');
    } catch { showToast('Could not remove'); }
  }, [showToast]);



  const detectCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      showToast('Location not supported on this device');
      return;
    }
    showToast('Detecting your location…');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lt, longitude: lg } = pos.coords;
        try {
          const { name, fullAddress, countryCode } = await preciseReverseGeocode(lt, lg);
          selectLocation({ lat: lt, lng: lg, name, fullAddress, countryCode });
          showToast(`📍 Location set: ${name}`);
        } catch {
          selectLocation({ lat: lt, lng: lg, name: 'Current Location' });
          showToast('📍 Location updated');
        }
      },
      (err) => {
        showToast(err.code === 1 ? 'Permission denied — enable location in settings' : 'Could not detect location');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, [selectLocation, showToast]);

  const advisoryData = useTravelSafety(countryCode);
  const [localSafety, setLocalSafety] = useState<{ score: number; level: number; label: string; color: string } | null>(null);


  // Splash screen
  if (splash) {
    setTimeout(() => setSplash(false), 2000);
    return (
      <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white">
        <img src={kipitaSplash} alt="Kipita" className="w-full h-full object-contain p-4" />
        <div className="absolute bottom-16 flex gap-2 justify-center">
          {[0, 1, 2].map(i => (
            <span key={i} className="w-2.5 h-2.5 rounded-full bg-kipita-red" style={{ animation: `dot-pulse 1.4s ease-in-out infinite`, animationDelay: `${i * 0.2}s` }} />
          ))}
        </div>
      </div>
    );
  }

  const renderScreen = () => {
    switch (tab) {
      case 'home':   return <HomeScreen weather={weather} forecast={forecast} locationName={locationName} fullAddress={fullAddress} countryCode={countryCode} lat={lat} lng={lng} onSwitchTab={switchTab} />;
      case 'ai': {
        let aiHandoffPrompt: string | undefined;
        let aiHandoffLabel: string | undefined;
        let aiItineraryTripId: string | undefined;
        if (screenHint === 'plan-trip') {
          aiHandoffPrompt = "I'd like to plan a trip with your help. Please ask me where I want to go, roughly when I want to travel, and how many days. Once you have the key details, give me a brief trip overview so I can confirm before you create it.";
          aiHandoffLabel = '✈️ AI Trip Planner';
        } else if (screenHint?.startsWith('chat:')) {
          try {
            const payload = JSON.parse(decodeURIComponent(escape(atob(screenHint.slice(5)))));
            aiHandoffPrompt = payload.prompt;
            aiHandoffLabel = payload.label;
            aiItineraryTripId = payload.tripId;
          } catch {}
        }
        const handleApplyItinerary = (tripId: string, items: Array<{ day: number; time: string; title: string }>) => {
          saveTrips(trips.map(t => {
            if (t.id !== tripId) return t;
            const newItems = items.map((it, idx) => ({
              id: `i-${Date.now()}-${idx}`,
              day: Number(it.day) || 1,
              time: typeof it.time === 'string' ? it.time : '12:00',
              title: String(it.title || 'Activity'),
              done: false,
            }));
            return { ...t, items: newItems };
          }));
        };
        return <AIScreen btcPrice={btcPrice} locationName={locationName} countryCode={countryCode} lat={lat} lng={lng} weather={weather} forecast={forecast} advisoryScore={advisoryData?.rawScore} localSafetyLabel={localSafety?.label} localSafetyScore={localSafety?.score} trips={trips} onCreateTrip={handleCreateTrip} onAddBooking={handleAddBooking} onBack={goBack} onSwitchTab={switchTab} handoffPrompt={aiHandoffPrompt} handoffLabel={aiHandoffLabel} itineraryTripId={aiItineraryTripId} onApplyItinerary={handleApplyItinerary} />;
      }
      case 'trips':  return <TripsScreen trips={trips} onSaveTrips={saveTrips} onBack={goBack} onSwitchTab={switchTab} initialHint={screenHint} onSetLocation={(loc) => {
        // Stash the user's real/home location the first time a trip overrides it
        if (!homeLocationRef.current) {
          homeLocationRef.current = { lat, lng, name: locationName, fullAddress, countryCode };
        }
        updateLocation(loc);
      }} />;
      case 'places': return <PlacesScreen locationName={locationName} lat={lat} lng={lng} initialView={screenHint as any} onBack={goBack} onSwitchTab={switchTab} />;
      case 'safety': return <SafetyScreen locationName={locationName} countryCode={countryCode} advisoryScore={advisoryData?.rawScore} lat={lat} lng={lng} onBack={goBack} />;
      // Lazy-loaded secondary screens
      case 'maps':     return <Suspense fallback={<ScreenLoader />}><MapsScreen lat={lat} lng={lng} merchants={merchants} loading={merchantsLoading} initialFilter={screenHint} onBack={goBack} /></Suspense>;
      case 'wallet':   return <Suspense fallback={<ScreenLoader />}><WalletScreen prices={prices} metals={metals} onOpenMaps={() => switchTab('maps', 'btc')} onBack={goBack} /></Suspense>;
      case 'atm':      return <Suspense fallback={<ScreenLoader />}><ATMScreen lat={lat} lng={lng} merchants={merchants} onBack={goBack} onViewOnMap={(filter) => switchTab('maps', filter)} /></Suspense>;
      case 'perks':    return <Suspense fallback={<ScreenLoader />}><PerksScreen onBack={goBack} /></Suspense>;
      case 'fuel':     return <Suspense fallback={<ScreenLoader />}><FuelScreen onBack={goBack} onSwitchTab={switchTab} /></Suspense>;
      case 'business':   return <Suspense fallback={<ScreenLoader />}><BusinessScreen onBack={goBack} /></Suspense>;
      case 'recreation': return <Suspense fallback={<ScreenLoader />}><RecreationScreen lat={lat} lng={lng} locationName={locationName} countryCode={countryCode} onBack={goBack} /></Suspense>;
    }
  };

  // Minimal inline fallback for lazy screen boundaries
  const ScreenLoader = () => (
    <div className="flex items-center justify-center h-full">
      <div className="w-6 h-6 border-2 border-kipita-red border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const filteredPresets = locationSearch.trim()
    ? PRESET_LOCATIONS.filter(l => l.name.toLowerCase().includes(locationSearch.toLowerCase()))
    : PRESET_LOCATIONS;

  const shared = { location: { lat, lng, name: locationName, fullAddress, countryCode }, updateLocation, trips, saveTrips, syncTrips: tripSync.flush, tripsReady: tripSync.ready };
  if (showOfflineMap) return <OfflineMapsScreen lat={lat} lng={lng} locationName={locationName} onBack={() => { setShowOfflineMap(false); clearOfflineMapUrl(); }} />;
  if (interfaceMode === 'wander') return <SharedAppContext.Provider value={shared}><Suspense fallback={<ScreenLoader />}><WanderRoot /></Suspense></SharedAppContext.Provider>;
  return (
    <SharedAppContext.Provider value={shared}><div className="flex flex-col h-dvh overflow-hidden bg-background">
      <ToastHost />

      {/* Top Bar */}
      <header className="min-h-[64px] bg-card border-b border-border shadow-sm flex flex-wrap items-center px-3 py-2 gap-2 relative z-[100] flex-shrink-0">
        <div className="flex-shrink-0">
          <img src={kipitaLogo} alt="Kipita" className="h-8 w-auto" />
        </div>
        <button onClick={() => setShowLocationPicker(true)}
          data-tour="header-location"
          className="flex-shrink-0 flex items-center gap-1 bg-black/5 hover:bg-black/10 transition-colors rounded-full px-2.5 py-1.5">
          <span className="ms text-base text-kipita-red">location_on</span>
          <div className="text-left leading-tight">
            <div className="text-[11px] font-bold text-kipita-navy">Change</div>
            <div className="text-[10px] text-muted-foreground -mt-0.5">Location</div>
          </div>
          <span className="ms text-sm text-kipita-navy/60">expand_more</span>
        </button>
        <div className="order-4 flex w-full items-center justify-between gap-2 relative min-[400px]:order-none min-[400px]:w-auto min-[400px]:justify-start">
          <button
            onClick={() => setShowForecast(v => !v)}
            className="flex items-center gap-0.5 px-1.5 py-1.5 rounded-kipita-sm text-xs font-bold text-kipita-navy hover:bg-black/5 transition-colors"
            title="Tap for 7-day forecast"
            aria-expanded={showForecast}
          >
            <span>{weather.emoji}</span>
            <span>{weather.temp}</span>
            <span className="ms text-xs text-kipita-navy/60">expand_more</span>
          </button>
          {showForecast && (
            <>
              <div className="fixed inset-0 z-[110]" onClick={() => setShowForecast(false)} />
              <div className="fixed top-28 inset-x-3 z-[120] bg-card min-[400px]:absolute min-[400px]:top-full min-[400px]:left-auto min-[400px]:right-0 min-[400px]:mt-1 min-[400px]:w-72 rounded-kipita shadow-xl border border-black/10 p-3">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="text-xs font-bold text-kipita-navy">{locationName?.split(',')[0] || 'Current'}</div>
                    <div className="text-[10px] text-muted-foreground">{weather.desc} · now</div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg leading-none">{weather.emoji}</div>
                    <div className="text-sm font-extrabold text-kipita-navy">{weather.temp}</div>
                  </div>
                </div>
                <div className="border-t border-black/10 pt-2">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">7-day forecast</div>
                    <div className="flex overflow-hidden rounded-md border border-border" aria-label="Temperature unit">
                      {(['C', 'F'] as const).map(unit => (
                        <button
                          key={unit}
                          onClick={() => setTemperatureUnit(unit)}
                          aria-pressed={temperatureUnit === unit}
                          aria-label={`Show temperature in degrees ${unit === 'C' ? 'Celsius' : 'Fahrenheit'}`}
                          className={`px-2 py-1 text-[11px] font-bold ${temperatureUnit === unit ? 'bg-kipita-red text-white' : 'bg-card text-foreground'}`}
                        >°{unit}</button>
                      ))}
                    </div>
                  </div>
                  {forecast.length === 0 ? (
                    <div className="text-[11px] text-muted-foreground py-2">Loading forecast…</div>
                  ) : (
                    <ul className="space-y-1">
                      {forecast.slice(0, 7).map(f => (
                        <li key={f.date} className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-kipita-navy w-12">{f.dayName}</span>
                          <span className="text-base">{f.emoji}</span>
                          <span className="text-muted-foreground flex-1 ml-2 truncate">{f.desc}</span>
                          <span className="font-bold text-kipita-navy">{f.high}°<span className="text-muted-foreground font-normal"> / {f.low}°</span></span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          )}
          <button onClick={() => setShowSOS(true)}
            data-tour="header-sos"
            className="bg-kipita-red rounded-md w-9 h-9 flex items-center justify-center flex-shrink-0 shadow-md"
            title="Emergency SOS">
            <span className="text-white font-extrabold text-[10px] tracking-wide">SOS</span>
          </button>
        </div>
        <button aria-label="Profile & settings" onClick={() => setShowProfile(!showProfile)}
          className="order-3 ml-auto w-10 h-10 rounded-full min-[400px]:order-none bg-black/5 hover:bg-black/10 transition-colors flex items-center justify-center overflow-hidden flex-shrink-0">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt="Profile" className="w-full h-full object-cover rounded-full" />
          ) : (
            <span className="ms text-2xl text-kipita-navy">account_circle</span>
          )}
        </button>
      </header>

      {/* VPN warning banner */}
      {vpnWarning && (
        <div className="bg-amber-100 border-b border-amber-300 text-amber-900 text-xs px-4 py-2 flex items-start gap-2 flex-shrink-0">
          <span className="ms text-base flex-shrink-0">vpn_lock</span>
          <span className="flex-1">{vpnWarning}</span>
          <button
            onClick={() => { try { sessionStorage.setItem('kip_vpn_dismissed', '1'); } catch {} setVpnDismissed(true); setVpnWarning(null); }}
            className="font-bold flex-shrink-0"
            aria-label="Dismiss"
          >✕</button>
        </div>
      )}

      {/* Lightweight toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[400] bg-kipita-navy text-white text-sm font-semibold px-4 py-2.5 rounded-full shadow-lg max-w-[90%] text-center">
          {toast}
        </div>
      )}

      {/* Location Picker Modal */}
      {showLocationPicker && (
        <>
          <div className="fixed inset-0 bg-black/50 z-[300]" onClick={() => setShowLocationPicker(false)} />
          <div className="fixed inset-x-3 top-2 max-w-md mx-auto bg-card rounded-2xl shadow-2xl z-[301] overflow-hidden flex flex-col" style={{ maxHeight: 'min(50dvh, 420px)' }}>
            <div className="px-5 pt-5 pb-3 flex-shrink-0">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-extrabold">Change Location</h3>
                <button onClick={() => setShowLocationPicker(false)} className="text-muted-foreground text-xl leading-none">&times;</button>
              </div>
              <div className="flex items-center gap-2 bg-muted rounded-kipita-sm px-3 py-2.5">
                <span className="ms text-muted-foreground text-lg">search</span>
                <input value={locationSearch} onChange={e => handleLocationSearch(e.target.value)}
                  placeholder="City, neighborhood, or postal code…" autoFocus
                  className="flex-1 bg-transparent outline-none text-sm" />
                {locationSearch && (
                  <button onClick={() => { setLocationSearch(''); setLocationSuggestions([]); }} className="text-muted-foreground text-sm">✕</button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-5">
              {/* Use current location button */}
              <button onClick={detectCurrentLocation}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-kipita hover:bg-muted transition-colors text-left mb-2">
                <span className="ms text-kipita-red text-xl">my_location</span>
                <div>
                  <div className="text-sm font-bold">Use Current Location</div>
                  <div className="text-[10px] text-muted-foreground">Detect via GPS</div>
                </div>
              </button>

              {/* Save current location (logged-in only) */}
              {user && (
                <button onClick={saveCurrentLocation}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-kipita hover:bg-muted transition-colors text-left mb-2">
                  <span className="ms text-kipita-gold text-xl">star</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold">Save current location</div>
                    <div className="text-[10px] text-muted-foreground truncate">{locationName}</div>
                  </div>
                </button>
              )}

              <hr className="border-border my-2" />

              {/* Saved locations (logged-in only) */}
              {user && savedLocations.length > 0 && (
                <div className="mb-3">
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">Saved Locations</p>
                  {savedLocations.map(s => (
                    <div key={s.id} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-muted transition-colors">
                      <button onClick={() => selectLocation({ lat: s.lat, lng: s.lng, name: s.name, fullAddress: s.full_address || undefined, countryCode: s.country_code || undefined })}
                        className="flex-1 flex items-center gap-3 text-left min-w-0">
                        <span className="ms text-kipita-gold text-lg">star</span>
                        <span className="text-sm font-semibold truncate">{s.name}</span>
                      </button>
                      <button onClick={() => deleteSavedLocation(s.id)} aria-label="Remove saved location"
                        className="ms text-muted-foreground hover:text-kipita-red text-base p-1">delete</button>
                    </div>
                  ))}
                  <hr className="border-border my-2" />
                </div>
              )}


              {/* Search results */}
              {locationSuggestions.length > 0 && (
                <div className="mb-3">
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">Search Results</p>
                  {locationSuggestions.map((s, i) => (
                    <div key={i} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-muted transition-colors">
                      <button onClick={() => selectLocation(s)} className="flex-1 flex items-center gap-3 text-left min-w-0">
                        <span className="ms text-muted-foreground text-lg">location_on</span>
                        <span className="text-sm font-semibold truncate">{s.name}</span>
                      </button>
                      {user && (
                        <button onClick={() => saveLocation(s)} aria-label="Save location"
                          className="ms text-kipita-gold hover:text-kipita-red text-lg p-1">star</button>
                      )}
                    </div>
                  ))}
                  <hr className="border-border my-2" />
                </div>
              )}


              {/* Preset locations */}
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">Popular Cities</p>
              <div className="space-y-0.5">
                {filteredPresets.map(loc => (
                  <button key={loc.name} onClick={() => selectLocation(loc)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted transition-colors text-left ${
                      locationName === loc.name ? 'bg-kipita-red/10' : ''
                    }`}>
                    <span className="ms text-muted-foreground text-lg">location_city</span>
                    <span className={`text-sm font-semibold ${locationName === loc.name ? 'text-kipita-red' : ''}`}>{loc.name}</span>
                    {locationName === loc.name && <span className="ms text-kipita-red text-sm ml-auto">check</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* SOS Modal — bottom sheet style matching screenshot */}
      {showSOS && (() => {
        const activeOrUpcoming = trips.find(t => t.status === 'active') || trips.find(t => t.status === 'upcoming');
        const tripMembers = activeOrUpcoming?.invites || [];
        const localEmergency = EMERGENCY_NUMBERS.find(e => e.country.includes(countryCode || 'USA')) || EMERGENCY_NUMBERS[0];
        const sosMessage = `🚨 EMERGENCY: I need help. My current location: https://maps.google.com/?q=${lat},${lng}`;
        const alertTripMembers = () => {
          if (tripMembers.length === 0) return;
          const subject = encodeURIComponent('🚨 Emergency Alert from Kipita');
          const body = encodeURIComponent(`${sosMessage}\n\n— Sent via Kipita SOS`);
          window.location.href = `mailto:${tripMembers.join(',')}?subject=${subject}&body=${body}`;
        };
        return (
          <>
            <div className="fixed inset-0 bg-black/60 z-[300]" onClick={() => setShowSOS(false)} />
            <div className="fixed inset-x-0 bottom-0 max-w-md mx-auto bg-card rounded-t-3xl shadow-2xl z-[301] overflow-hidden max-h-[85vh] flex flex-col">
              {/* Drag handle */}
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
              </div>
              {/* Header */}
              <div className="flex items-start justify-between px-5 pt-2 pb-3">
                <div>
                  <h3 className="text-kipita-red font-extrabold text-lg flex items-center gap-1.5">
                    SOS Emergency <span className="text-base">🆘</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Alert your trip members and get help fast</p>
                </div>
                <button onClick={() => setShowSOS(false)} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:bg-muted/70">
                  <span className="text-lg leading-none">&times;</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 pb-6 space-y-4">
                {/* Emergency Mode banner */}
                <div className="bg-gradient-to-br from-kipita-red to-rose-600 rounded-2xl p-4 flex items-center gap-3 shadow-lg">
                  <span className="text-3xl">🚨</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-white font-extrabold text-sm">Emergency Mode</div>
                    <div className="text-white/80 text-[11px] leading-snug">Use the buttons below to alert your group or get to safety</div>
                  </div>
                </div>

                {/* Trip Members alert */}
                <div>
                  <div className="text-xs font-bold text-foreground mb-2">Trip Members</div>
                  {tripMembers.length === 0 ? (
                    <div className="bg-muted/60 rounded-xl p-4 text-center">
                      <div className="text-xs text-muted-foreground">No trip members to alert.</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">Add people to a trip to enable group alerts.</div>
                    </div>
                  ) : (
                    <button
                      onClick={alertTripMembers}
                      className="w-full bg-kipita-red text-white rounded-xl p-3 text-left flex items-center gap-3 hover:opacity-95 active:scale-[0.98] transition-all"
                    >
                      <span className="text-xl">📨</span>
                      <div className="flex-1">
                        <div className="font-bold text-sm">Alert {tripMembers.length} member{tripMembers.length > 1 ? 's' : ''}</div>
                        <div className="text-[11px] text-white/80 truncate">{tripMembers.join(', ')}</div>
                      </div>
                      <span className="ms text-lg">arrow_forward</span>
                    </button>
                  )}
                </div>

                {/* Get Help Now */}
                <div>
                  <div className="text-xs font-bold text-foreground mb-2">Get Help Now</div>
                  <div className="space-y-2">
                    <a
                      href={`https://www.google.com/maps/search/hospital/@${lat},${lng},14z`}
                      target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 bg-orange-50 rounded-xl no-underline hover:bg-orange-100 transition-colors active:scale-[0.98]"
                    >
                      <span className="text-2xl">🏥</span>
                      <div className="flex-1">
                        <div className="font-bold text-sm text-foreground">Navigate to Hospital</div>
                        <div className="text-[11px] text-muted-foreground">Opens maps with nearest hospital</div>
                      </div>
                      <span className="ms text-kipita-red text-lg">arrow_forward</span>
                    </a>
                    <a
                      href={`https://www.google.com/maps/search/fire+station/@${lat},${lng},14z`}
                      target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 bg-rose-50 rounded-xl no-underline hover:bg-rose-100 transition-colors active:scale-[0.98]"
                    >
                      <span className="text-2xl">🚒</span>
                      <div className="flex-1">
                        <div className="font-bold text-sm text-foreground">Navigate to Fire Station</div>
                        <div className="text-[11px] text-muted-foreground">Opens maps with nearest fire station</div>
                      </div>
                      <span className="ms text-kipita-red text-lg">arrow_forward</span>
                    </a>
                    <a
                      href={`tel:${localEmergency.police}`}
                      className="flex items-center gap-3 p-3 bg-emerald-50 rounded-xl no-underline hover:bg-emerald-100 transition-colors active:scale-[0.98]"
                    >
                      <span className="text-2xl">📞</span>
                      <div className="flex-1">
                        <div className="font-bold text-sm text-foreground">Call Emergency Services</div>
                        <div className="text-[11px] text-muted-foreground">Dial {localEmergency.police} ({localEmergency.country.replace(/[🇺🇸🇬🇧🇪🇺🇹🇭🇯🇵🇲🇽🇧🇷🇮🇩 ]/g, '').trim() || 'local'}) — adjust for local emergency number</div>
                      </div>
                      <span className="ms text-kipita-red text-lg">arrow_forward</span>
                    </a>
                  </div>
                </div>

                {/* Share location */}
                <button
                  onClick={() => {
                    if (navigator.share) {
                      navigator.share({ title: 'My Location', text: sosMessage });
                    } else {
                      navigator.clipboard.writeText(sosMessage);
                      alert('Location link copied to clipboard!');
                    }
                  }}
                  className="w-full bg-muted text-foreground font-semibold text-xs px-4 py-3 rounded-xl hover:bg-muted/70 transition-colors"
                >
                  📤 Share Location with Anyone
                </button>
              </div>
            </div>
          </>
        );
      })()}

      {/* Profile dropdown */}
      {showProfile && (
        <>
          <div className="fixed inset-0 z-[150]" onClick={() => { setShowProfile(false); setShowLangPicker(false); }} />
          <div className="absolute top-[76px] right-2 bg-card border border-border rounded-kipita shadow-lg min-w-[260px] max-w-[300px] z-[200] max-h-[calc(100dvh-90px)] overflow-y-auto">
            <div className="flex items-center gap-3 p-4">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" />
              ) : (
                <span className="ms text-4xl text-muted-foreground">account_circle</span>
              )}
              <div className="min-w-0">
                <div className="text-sm font-bold leading-5 [overflow-wrap:anywhere]">{profile?.display_name || user?.email?.split('@')[0] || t('profile.guest')}</div>
                <div className="text-xs text-muted-foreground leading-5 [overflow-wrap:anywhere]">{user?.email || t('profile.notSignedIn')}</div>
              </div>
            </div>
            <hr className="border-border" />
            {!showLangPicker ? (
              <>
                <button
                  onClick={() => {
                    setEditName(profile?.display_name || user?.email?.split('@')[0] || '');
                    setEditCity(profile?.home_city || '');
                    setShowProfile(false);
                    setShowEditProfile(true);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium hover:bg-muted transition-colors">
                  <span className="ms text-lg text-muted-foreground">edit</span> {t('profile.edit')}
                </button>
                <button
                  onClick={() => setShowLangPicker(true)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-sm font-medium hover:bg-muted transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <span className="ms text-lg text-muted-foreground">language</span> {t('profile.language')}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {SUPPORTED_LANGUAGES.find(l => l.code === lang)?.flag} {SUPPORTED_LANGUAGES.find(l => l.code === lang)?.label}
                  </span>
                </button>
                <button
                  onClick={() => { setShowProfile(false); switchTab('business'); }}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium hover:bg-muted transition-colors">
                  <span className="ms text-lg text-muted-foreground">storefront</span> Business Account
                </button>
                <div className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm font-medium"><span>Classic</span><Switch label="Classic" checked={false} onChange={(v) => { if (v) { setShowProfile(false); setInterface('wander'); } }} /></div>
                <hr className="border-border" />
                <div className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Tutorials</div>
                <button
                  onClick={() => {
                    resetAllTours();
                    setShowProfile(false);
                    setActiveTour(tab);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium hover:bg-muted transition-colors"
                >
                  <span className="ms text-lg text-muted-foreground">school</span> {t('profile.replayTour')}
                </button>
                {(['home','ai','trips','places'] as TabId[]).map(tid => (
                  <button
                    key={tid}
                    onClick={() => {
                      try { localStorage.removeItem(`kip_tour_${tid}_done`); } catch {}
                      setShowProfile(false);
                      switchTab(tid);
                      setTimeout(() => setActiveTour(tid), 400);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-medium hover:bg-muted transition-colors text-muted-foreground"
                  >
                    <span className="ms text-base">play_circle</span> {NAV_LABELS[tid] || tid} tutorial
                  </button>
                ))}
                <hr className="border-border" />
                {user ? (
                  <button
                    onClick={async () => { setShowProfile(false); await signOut(); }}
                    className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium text-kipita-red hover:bg-muted transition-colors"
                  >
                    <span className="ms text-lg">logout</span> {t('profile.signOut')}
                  </button>
                ) : (
                  <button
                    onClick={() => { setShowProfile(false); window.dispatchEvent(new Event('kip-show-auth')); }}
                    className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-bold text-kipita-red hover:bg-muted transition-colors"
                  >
                    <span className="ms text-lg">login</span> Sign in
                  </button>
                )}
              </>
            ) : (
              <div className="max-h-[320px] overflow-y-auto">
                <button
                  onClick={() => setShowLangPicker(false)}
                  className="w-full flex items-center gap-2 px-4 py-3 text-xs font-semibold text-muted-foreground hover:bg-muted transition-colors border-b border-border"
                >
                  <span className="ms text-base">arrow_back</span> {t('common.back')}
                </button>
                {SUPPORTED_LANGUAGES.map(l => (
                  <button
                    key={l.code}
                    onClick={() => { setLang(l.code as LangCode); setShowLangPicker(false); }}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium hover:bg-muted transition-colors ${lang === l.code ? 'bg-muted' : ''}`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="text-lg">{l.flag}</span> {l.label}
                    </span>
                    {lang === l.code && <span className="ms text-base text-kipita-red">check</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Edit Profile Modal */}
      {showEditProfile && (
        <>
          <div className="fixed inset-0 bg-black/50 z-[300]" onClick={() => setShowEditProfile(false)} />
          <div className="fixed inset-x-4 top-[20%] max-w-md mx-auto bg-card rounded-2xl shadow-2xl z-[301] overflow-hidden">
            <div className="px-5 pt-5 pb-3">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-extrabold">Edit Profile</h3>
                <button onClick={() => setShowEditProfile(false)} className="text-muted-foreground text-xl leading-none">&times;</button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Display Name</label>
                  <input
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    placeholder="Your name"
                    className="w-full bg-muted rounded-kipita-sm px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-kipita-red"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Home City</label>
                  <input
                    value={editCity}
                    onChange={e => setEditCity(e.target.value)}
                    placeholder="e.g. New York"
                    className="w-full bg-muted rounded-kipita-sm px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-kipita-red"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 pb-5 flex gap-2 mt-2">
              <button onClick={() => setShowEditProfile(false)} className="flex-1 py-2.5 rounded-kipita-sm bg-muted text-sm font-semibold">Cancel</button>
              <button
                disabled={editSaving}
                onClick={async () => {
                  if (!user) return;
                  setEditSaving(true);
                  try {
                    const { supabase: sb } = await import('@/integrations/supabase/client');
                    await sb.from('profiles').upsert({
                      user_id: user.id,
                      display_name: editName.trim() || null,
                      home_city: editCity.trim() || null,
                    }, { onConflict: 'user_id' });
                    await refreshProfile();
                    setShowEditProfile(false);
                    showToast('Profile updated!');
                  } catch {
                    showToast('Failed to save — please try again.');
                  }
                  setEditSaving(false);
                }}
                className="flex-1 py-2.5 rounded-kipita-sm bg-kipita-red text-white text-sm font-bold disabled:opacity-50"
              >
                {editSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Persistent location + safety bar — consistent across every screen */}
      <LocationSafetyBar
        locationName={locationName}
        fullAddress={fullAddress}
        countryCode={countryCode}
        lat={lat}
        lng={lng}
        onTap={() => switchTab('safety')}
        onResolved={setLocalSafety}
      />

      {/* Main Content */}
      <main className="flex-1 overflow-hidden relative">
        <ErrorBoundary>
          <div key={tab} className="screen-enter h-full">
            {renderScreen()}
          </div>
        </ErrorBoundary>
      </main>

      {/* Bottom Nav — bubbly motion */}
      <nav aria-label="Main navigation" className="glass border-t border-border shadow-[0_-4px_24px_rgba(0,0,0,.06)] flex items-stretch flex-shrink-0 z-[100]"
        style={{ minHeight: 'calc(72px + env(safe-area-inset-bottom, 0px))', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {NAV_ITEMS.map(item => {
          const active = tab === item.id;
          return (
            <button key={item.id} onClick={() => switchTab(item.id)}
              data-tour={`nav-${item.id}`}
              className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 text-xs font-bold transition-colors ${
                active ? 'text-kipita-red' : 'text-muted-foreground'
              }`}>
              <span
                key={`${item.id}-${active}`}
                data-active={active}
                className={`ms text-2xl tab-bubbly ${active ? 'text-kipita-red' : ''}`}
                style={active ? { transform: 'scale(1.15)' } : undefined}
              >
                {item.icon}
              </span>
              <span className="text-center leading-5 whitespace-normal">{NAV_LABELS[item.id] ?? item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* First-time onboarding tour */}
      {activeTour && (
        <OnboardingTour
          tourId={activeTour}
          steps={TOURS[activeTour] || []}
          onClose={() => setActiveTour(null)}
        />
      )}
    </div></SharedAppContext.Provider>
  );
}