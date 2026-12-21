import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, LocateFixed, MapPin, Navigation, Trash2, WifiOff, X } from 'lucide-react';
import { Map, Marker, NavigationControl, addProtocol, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useAuth } from '@/auth/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useFavorites } from '@/lib/favorites';
import { cacheSavedLocations, readCachedSavedLocations, type SavedLocation } from '@/lib/savedLocationsCache';
import {
  KM_PER_MILE, OFFLINE_PROTOCOL, deleteRegion, downloadRegion, getRoadGraph, upgradeRegionRoads,
  formatBytes, formatDistance, getOfflineStyle, getRegions, onRegionsChanged, readOfflineResource, regionBounds,
  regionCovers, tilesForRegion, type DownloadProgress, type OfflineRegion,
} from '@/lib/offlineMap';
import { routeOnRoads, type RoadGraph, type TravelMode } from '@/lib/offlineRoadRouting';
import { offlineAppReady } from '@/lib/offlineApp';
import { offlineSavedPlaces, type OfflineSavedPlace as Pin } from '@/lib/offlineSavedPlaces';

setWorkerUrl(workerUrl);
addProtocol(OFFLINE_PROTOCOL, async (params) => {
  const result = await readOfflineResource(params.url, params.type === 'json');
  return result as { data: ArrayBuffer };
});
interface Props { lat?: number; lng?: number; locationName?: string; onBack?: () => void }
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold';

export default function OfflineMapsScreen({ lat = 40.7128, lng = -74.006, locationName = 'Selected area', onBack }: Props) {
  const { user } = useAuth();
  const { favorites } = useFavorites();
  const [online, setOnline] = useState(navigator.onLine);
  const [saved, setSaved] = useState<SavedLocation[]>([]);
  const [regions, setRegions] = useState(getRegions);
  const [regionId, setRegionId] = useState(() => getRegions().find(r => regionCovers(r, lat, lng))?.id || getRegions()[0]?.id || '');
  const [target, setTarget] = useState<Pin | null>(null);
  const [savedSearch, setSavedSearch] = useState('');
  const [mode, setMode] = useState<TravelMode>('walking');
  const [roadData, setRoadData] = useState<{ id: string; graph: RoadGraph | null } | null>(null);
  const [roadLoading, setRoadLoading] = useState(false);
  const [upgradingRoads, setUpgradingRoads] = useState(false);
  const [roadError, setRoadError] = useState('');
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [name, setName] = useState(locationName);
  const [miles, setMiles] = useState(5);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [appReady, setAppReady] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');
  const [styleRevision, setStyleRevision] = useState(0);
  const [deleting, setDeleting] = useState<string | null>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const pinMarkers = useRef<Marker[]>([]);
  const gpsMarker = useRef<Marker | null>(null);
  const controller = useRef<AbortController | null>(null);
  const watchId = useRef<number | null>(null);
  const region = regions.find(r => r.id === regionId) || null;
  const graph = roadData?.id === regionId ? roadData.graph : null;
  const route = useMemo(() => graph && gps && target && region && gps.accuracy <= 80 && regionCovers(region, gps.lat, gps.lng) && regionCovers(region, target.lat, target.lng) ? routeOnRoads(graph, gps, target, mode) : null, [graph, gps, target, mode, region]);
  const pins = useMemo(() => offlineSavedPlaces(favorites, saved), [favorites, saved]);
  const visiblePins = useMemo(() => {
    const query = savedSearch.trim().toLowerCase();
    return pins.filter(p => `${p.name} ${p.address} ${p.category}`.toLowerCase().includes(query))
      .sort((a, b) => Number(regions.some(r => regionCovers(r, b.lat, b.lng))) - Number(regions.some(r => regionCovers(r, a.lat, a.lng))));
  }, [pins, savedSearch, regions]);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync); window.addEventListener('offline', sync);
    const unsubscribe = onRegionsChanged(() => setRegions(getRegions()));
    offlineAppReady().then(setAppReady).catch(() => {});
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); unsubscribe(); controller.current?.abort(); };
  }, []);
  useEffect(() => {
    let active = true;
    if (!user) { setSaved([]); return; }
    setSaved(readCachedSavedLocations(user.id));
    if (online) supabase.from('saved_locations').select('id,name,full_address,country_code,lat,lng').order('created_at', { ascending: false }).then(({ data, error }) => {
      if (!active || error || !data) return;
      cacheSavedLocations(user.id, data); setSaved(data);
    });
    return () => { active = false; };
  }, [user?.id, online]);
  useEffect(() => {
    let active = true;
    setRoadError(''); setRoadLoading(!!regionId);
    if (!regionId) { setRoadData(null); return; }
    getRoadGraph(regionId).then(graph => { if (active) setRoadData({ id: regionId, graph }); })
      .catch(() => { if (active) { setRoadData({ id: regionId, graph: null }); setRoadError('Downloaded streets could not be read. Download streets for this area again.'); } })
      .finally(() => { if (active) setRoadLoading(false); });
    return () => { active = false; };
  }, [regionId, styleRevision]);
  useEffect(() => {
    let cancelled = false;
    let map: Map | null = null;
    setMapReady(false); setMapError('');
    (async () => {
      const downloadedStyle = region ? await getOfflineStyle() : null;
      if (cancelled || !mapEl.current) return;
      if (!online && !downloadedStyle) { setMapError('Download an area while connected to see its map without service.'); return; }
      map = new Map({
        container: mapEl.current,
        style: (downloadedStyle || 'https://tiles.openfreemap.org/styles/liberty') as StyleSpecification,
        center: [region?.lng ?? lng, region?.lat ?? lat], zoom: 12, maxZoom: 18,
        attributionControl: {},
      });
      if (region) {
        const b = regionBounds(region);
        map.setMaxBounds([[b.west, b.south], [b.east, b.north]]);
      }
      map.addControl(new NavigationControl({ showCompass: true }), 'top-right');
      map.on('load', () => { if (!cancelled) setMapReady(true); });
      map.on('error', () => { if (!cancelled) setMapError('Some map details could not be loaded. Try downloading this area again while connected.'); });
      mapRef.current = map;
    })().catch(() => { if (!cancelled) setMapError('The map could not open. Try again while connected.'); });
    return () => { cancelled = true; pinMarkers.current.forEach(m => m.remove()); pinMarkers.current = []; gpsMarker.current?.remove(); gpsMarker.current = null; map?.remove(); mapRef.current = null; };
  }, [regionId, styleRevision]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    pinMarkers.current.forEach(m => m.remove());
    pinMarkers.current = pins.filter(p => !region || regionCovers(region, p.lat, p.lng)).map(p => {
      const el = document.createElement('button');
      el.type = 'button'; el.title = p.name; el.setAttribute('aria-label', `Select ${p.name} on map`);
      el.textContent = '♥'; el.style.cssText = 'background:#DD3B49;color:white;border:2px solid white;border-radius:50%;width:32px;height:32px;font-size:18px;box-shadow:0 2px 6px #0005;cursor:pointer';
      el.onclick = () => { setTarget(p); setName(p.name); map.flyTo({ center: [p.lng, p.lat], zoom: 15 }); };
      return new Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
    });
  }, [mapReady, pins, region]);
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !gps) return;
    if (!gpsMarker.current) {
      const el = document.createElement('div'); el.setAttribute('aria-label', 'Your GPS position');
      el.style.cssText = 'width:20px;height:20px;background:#2563eb;border:3px solid white;border-radius:50%;box-shadow:0 0 0 6px #2563eb33';
      gpsMarker.current = new Marker({ element: el }).setLngLat([gps.lng, gps.lat]).addTo(map);
    } else gpsMarker.current.setLngLat([gps.lng, gps.lat]);
  }, [mapReady, gps]);
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !map.isStyleLoaded()) return;
    const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: route ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route.coordinates } }] : [] };
    const source = map.getSource('saved-direction') as { setData: (data: GeoJSON.FeatureCollection) => void } | undefined;
    if (source) source.setData(data);
    else {
      map.addSource('saved-direction', { type: 'geojson', data });
      map.addLayer({ id: 'saved-direction', type: 'line', source: 'saved-direction', paint: { 'line-color': '#DD3B49', 'line-width': 5 } });
    }
  }, [route, mapReady]);
  useEffect(() => {
    if (mapReady && target && (!region || regionCovers(region, target.lat, target.lng))) {
      mapRef.current?.flyTo({ center: [target.lng, target.lat], zoom: 15 });
    }
  }, [mapReady, target, regionId]);
  useEffect(() => () => { if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current); }, []);

  const startGps = () => {
    if (watchId.current !== null) { navigator.geolocation.clearWatch(watchId.current); watchId.current = null; setGpsActive(false); return; }
    if (!navigator.geolocation) { setGpsError('This browser does not support location.'); return; }
    setGpsError(''); setGpsActive(true);
    watchId.current = navigator.geolocation.watchPosition(p => {
      const pos = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
      setGps(pos);
    }, e => {
      setGpsError(e.code === 1 ? 'Allow location access to see your position.' : 'GPS has not found your position. Try moving outdoors; GPS can work without service.');
      if (e.code === 1) { if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current); watchId.current = null; setGpsActive(false); }
    }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
  };
  const focusPin = useCallback((p: Pin) => {
    const covering = regions.find(r => regionCovers(r, p.lat, p.lng));
    setTarget(p);
    if (covering && covering.id !== regionId) { setRegionId(covering.id); return; }
    if (!region || regionCovers(region, p.lat, p.lng)) mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 15 });
  }, [regions, region, regionId]);
  const doDownload = async () => {
    if (!online) { setError('Connect to Wi-Fi or mobile data before downloading.'); return; }
    const center = target || { lat, lng };
    const area = { name: name.trim() || target?.name || locationName, lat: center.lat, lng: center.lng, radiusKm: miles * KM_PER_MILE };
    if (tilesForRegion(area).length > 1500) { setError('This area is too large at this latitude. Choose a smaller radius.'); return; }
    setError(''); setMessage(''); setProgress({ done: 0, total: 0 });
    const ctrl = new AbortController(); controller.current = ctrl;
    try {
      const downloaded = await downloadRegion(area, setProgress, ctrl.signal);
      setRegionId(downloaded.id); setStyleRevision(v => v + 1);
      setMessage('Map and streets downloaded. Walking and driving routes are available without service.');
      setAppReady(await offlineAppReady());
    } catch (e) {
      setError(ctrl.signal.aborted ? 'Download cancelled. Download again to resume.' : e instanceof Error ? `${e.message} Download again while connected; completed map tiles will be reused.` : 'Download did not finish. Check your connection and device storage, then retry.');
    } finally { setProgress(null); controller.current = null; }
  };
  const upgradeRoads = async () => {
    if (!region || !online || upgradingRoads || progress) return;
    const ctrl = new AbortController(); controller.current = ctrl;
    setUpgradingRoads(true); setError(''); setMessage('');
    try { await upgradeRegionRoads(region.id, ctrl.signal); setStyleRevision(v => v + 1); setMessage('Streets saved for walking and driving routes without service.'); }
    catch (e) { setError(ctrl.signal.aborted ? 'Street download cancelled. Your map is unchanged.' : e instanceof Error ? e.message : 'Street download failed. Reconnect and retry.'); }
    finally { setUpgradingRoads(false); controller.current = null; }
  };
  const showRoute = () => {
    if (!route || !mapRef.current) return;
    const xs = route.coordinates.map(c => c[0]), ys = route.coordinates.map(c => c[1]);
    mapRef.current.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 65, maxZoom: 16 });
  };
  const remove = async (r: OfflineRegion) => {
    setDeleting(r.id); setError('');
    try { await deleteRegion(r.id); if (regionId === r.id) setRegionId(getRegions()[0]?.id || ''); setStyleRevision(v => v + 1); }
    catch { setError('The downloaded map could not be removed. Please try again.'); }
    finally { setDeleting(null); }
  };
  const back = () => {
    if (onBack) onBack();
    else { const url = new URL(location.href); url.searchParams.delete('offline-map'); location.assign(url.pathname); }
  };
  const percent = progress?.total ? Math.round(progress.done / progress.total * 100) : 0;
  const outOfArea = target && region && !regionCovers(region, target.lat, target.lng);

  return <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
    <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-3">
      <button onClick={back} className={`${action} px-2`} aria-label="Back from offline maps"><ArrowLeft className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1"><h1 className="text-lg font-extrabold">Offline maps</h1><p className="text-xs text-muted-foreground">Download before you lose service</p></div>
      {!online && <span className="flex items-center gap-1 text-sm"><WifiOff className="h-4 w-4" /> Offline</span>}
    </header>
    <main className="min-h-0 flex-1 overflow-y-auto lg:flex lg:overflow-hidden">
      <section className="relative h-[42dvh] min-h-[250px] lg:h-full lg:min-h-0 lg:flex-1" aria-label="Offline area map">
        <div ref={mapEl} className="absolute inset-0" data-testid="offline-map-canvas" data-state={mapReady ? 'ready' : 'loading'} />
        {!mapReady && !mapError && <div role="status" className="absolute bottom-10 left-3 rounded-xl bg-card px-3 py-2 text-sm shadow">Opening map…</div>}
        {mapError && <div className="absolute bottom-10 left-3 right-3 rounded-xl bg-card p-3 text-sm shadow" role="status">{mapError}</div>}
        <div className="absolute left-3 top-3 max-w-[70%] rounded-xl bg-kipita-navy px-3 py-2 text-sm font-semibold text-white shadow [overflow-wrap:anywhere]">{region ? `${region.name} · downloaded` : 'Online preview'}</div>
        <button onClick={startGps} className={`${action} absolute bottom-10 right-3 bg-card shadow-lg`}><LocateFixed className="h-5 w-5 text-primary" />{gpsActive ? 'Stop GPS' : 'Use GPS'}</button>
      </section>
      <aside className="space-y-5 p-4 pb-10 lg:w-[380px] lg:shrink-0 lg:overflow-y-auto">
        <p className="rounded-xl bg-muted p-3 text-sm leading-6">Maps and saved places stay on this device. Clearing browser storage removes downloads. Walking and driving routes follow downloaded roads and paths, not a straight line. Keep GPS on for updated directions. Follow local signs and check the final entrance; offline maps cannot know live closures.</p>
        {!appReady && <p className="text-xs leading-5 text-muted-foreground">Full offline reopening is available on the published app at kipita.com after its offline files finish saving. Downloads can be checked here, but the editor preview cannot reopen without internet.</p>}
        {gpsError && <p role="alert" className="text-sm text-primary">{gpsError}</p>}
        {gps && <p className="text-xs text-muted-foreground">GPS accuracy: about {Math.round(gps.accuracy)} m{region && !regionCovers(region, gps.lat, gps.lng) ? ' · Your position is outside this downloaded area.' : ''}</p>}
        {target && <section className="rounded-xl border border-border p-3">
          <div className="flex items-start justify-between gap-2"><h2 className="min-w-0 font-bold [overflow-wrap:anywhere]">{target.name}</h2><button onClick={() => setTarget(null)} aria-label="Clear selected place" className="shrink-0 p-2"><X className="h-4 w-4" /></button></div>
          <p className="text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">{target.address}</p>
          <div className="mt-3 flex gap-2" role="group" aria-label="Navigation mode">
            {(['walking', 'driving'] as const).map(m => <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={`${action} flex-1 bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground`}>{m === 'walking' ? 'Walking' : 'Driving'}</button>)}
          </div>
          {!gpsActive && <button onClick={startGps} className={`${action} mt-2 bg-primary text-primary-foreground`}><Navigation className="h-4 w-4 shrink-0" />Start GPS guidance</button>}
          {roadLoading && <p role="status" className="mt-2 text-sm">Loading downloaded streets…</p>}
          {roadError && <p role="alert" className="mt-2 text-sm text-primary">{roadError}</p>}
          {!roadLoading && !graph && <p role="status" className="mt-2 text-sm leading-6">{region ? 'This map needs its street download before road navigation can work.' : 'Download this place’s map area and streets before using offline navigation.'}</p>}
          {graph && !gps && <p role="status" className="mt-2 text-sm">Start GPS to calculate a route along downloaded roads.</p>}
          {graph && gps && !route && <p role="status" className="mt-2 text-sm leading-6">{gps.accuracy > 80 ? 'GPS accuracy is too low for road directions. Move outdoors and try again.' : region && !regionCovers(region, gps.lat, gps.lng) ? 'Your GPS position is outside this downloaded area. Download an area covering both you and this place.' : `No connected ${mode} route is available in the downloaded streets. Try a larger download or check the nearest accessible entrance. No straight-line route will be substituted.`}</p>}
          {route && <div className="mt-3 space-y-2" aria-label="Road route">
            <p className="font-semibold">{formatDistance(route.km)} · {mode === 'walking' ? 'Walking' : 'Driving'} via roads</p>
            <button onClick={showRoute} className={`${action} bg-muted`}>Show full route</button>
            {route.startGapKm > 0.015 && <p className="text-xs leading-5 text-muted-foreground">Your GPS position is {formatDistance(route.startGapKm)} from the route start. Check how to reach that road safely.</p>}
            <ol aria-label="Road directions" className="space-y-2">
              {route.steps.map((step, i) => <li key={i} className="rounded-lg bg-muted p-2 text-sm leading-6 [overflow-wrap:anywhere]"><span className="font-semibold">{i + 1}. {step.instruction}</span><span className="block text-xs text-muted-foreground">{formatDistance(step.km)}</span></li>)}
            </ol>
            <p className="text-xs leading-5 text-muted-foreground">Route ends at the nearest mapped {mode === 'driving' ? 'drivable road' : 'road or path'}{route.endGapKm > 0.015 ? `, ${formatDistance(route.endGapKm)} from the saved place` : ''}. Check the entrance{mode === 'driving' ? ' and parking' : ''}; final access is not mapped.</p>
          </div>}
          {!regions.some(r => regionCovers(r, target.lat, target.lng)) && <p className="mt-2 text-xs text-primary">{online ? 'Download an area around this place before going offline.' : 'This place is saved, but its map area was not downloaded. Reconnect to download its streets.'}</p>}
          {outOfArea && <p className="mt-2 text-xs text-primary">This place is outside the selected download.</p>}
        </section>}
        {region && !roadLoading && !graph && <section className="space-y-2 rounded-xl bg-muted p-3">
          <h2 className="font-bold">Add road navigation</h2>
          <p className="text-sm leading-6">Older downloads contain the map only. Save this area’s streets while connected to enable walking and driving routes.</p>
          {upgradingRoads ? <><p role="status" className="text-sm">Downloading streets…</p><button onClick={() => controller.current?.abort()} className={`${action} bg-card`}>Cancel street download</button></> : <button onClick={upgradeRoads} disabled={!online || !!progress} className={`${action} bg-primary text-primary-foreground disabled:opacity-50`}>Download streets for this area</button>}
        </section>}
        <section className="space-y-3" aria-label="Saved places">
          <h2 className="font-bold">Saved places ({pins.length})</h2>
          <p className="text-sm leading-6 text-muted-foreground">Your saved restaurants, attractions and account locations stay on this device. Choose one to view it on the map and use GPS without Wi-Fi or mobile data.</p>
          {pins.length > 0 && <input aria-label="Search saved places" type="search" value={savedSearch} onChange={e => setSavedSearch(e.target.value)} placeholder="Search name, category or address" className="min-h-11 w-full rounded-xl border border-border bg-card px-3 text-sm" />}
          {!pins.length && <p className="text-sm text-muted-foreground">Save a restaurant or place with its heart, or save a location in the location picker, before going offline.</p>}
          {pins.length > 0 && !visiblePins.length && <p role="status" className="text-sm text-muted-foreground">No saved places match your search.</p>}
          {visiblePins.map(p => {
            const available = regions.some(r => regionCovers(r, p.lat, p.lng));
            return <button key={p.id} onClick={() => { focusPin(p); setName(p.name); }} aria-label={`Guide me to ${p.name}`} aria-pressed={target?.id === p.id} className="flex min-h-11 w-full items-start gap-3 rounded-xl border border-border p-3 text-left aria-pressed:bg-muted">
              <MapPin className="mt-1 h-5 w-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1"><span className="block font-semibold leading-6 [overflow-wrap:anywhere]">{p.name}</span><span className="block text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">{p.category} · {p.address}</span><span className={`mt-1 block text-xs font-semibold leading-5 ${available ? 'text-kipita-green' : 'text-muted-foreground'}`}>{available ? 'Map available offline' : 'Saved · map area not downloaded'}</span></span>
            </button>;
          })}
        </section>
        <section className="space-y-3">
          <h2 className="font-bold">Download an area</h2>
          <p className="text-xs leading-5 text-muted-foreground">Centered on {target?.name || locationName}. Choose a saved place below to download around it, or change your location in the app first.</p>
          <label className="block text-sm font-semibold">Area name<input aria-label="Area name" value={name} onChange={e => setName(e.target.value)} disabled={!!progress || upgradingRoads} maxLength={100} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-card px-3 font-normal" /></label>
          <label className="block text-sm font-semibold">Download radius<select aria-label="Download radius" value={miles} onChange={e => setMiles(Number(e.target.value))} disabled={!!progress || upgradingRoads} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-card px-3 font-normal"><option value={2}>2 miles · smaller download</option><option value={5}>5 miles</option><option value={10}>10 miles · more detail to save</option></select></label>
          <p className="text-xs text-muted-foreground">{tilesForRegion({ lat: target?.lat ?? lat, lng: target?.lng ?? lng, radiusKm: miles * KM_PER_MILE }).length} map tiles · Size varies by area. Keep this screen open until complete.</p>
          {progress ? <div className="space-y-2"><progress aria-label="Map download progress" value={percent} max={100} className="w-full accent-primary" /><p role="status" className="text-sm">Downloading map and streets… {percent}% ({progress.done}/{progress.total || '…'})</p><button onClick={() => controller.current?.abort()} className={`${action} bg-muted`}>Cancel download</button></div> : <button onClick={doDownload} disabled={!online || !!deleting || upgradingRoads} className={`${action} w-full bg-primary text-primary-foreground disabled:opacity-50`}><Download className="h-4 w-4" />Download map</button>}
          {error && <p role="alert" className="text-sm leading-6 text-primary">{error}</p>}
          {message && <p role="status" className="text-sm leading-6 text-kipita-green">{message}</p>}
        </section>
        <section className="space-y-2"><h2 className="font-bold">Downloaded areas ({regions.length})</h2>
          {!regions.length && <p className="text-sm text-muted-foreground">No areas downloaded yet.</p>}
          {regions.map(r => <div key={r.id} className="flex items-center gap-2 rounded-xl bg-muted p-2"><button disabled={!!progress || upgradingRoads} onClick={() => { setRegionId(r.id); setTarget(null); }} aria-pressed={r.id === regionId} className="min-h-11 min-w-0 flex-1 rounded-lg p-2 text-left aria-pressed:bg-card"><span className="block font-semibold [overflow-wrap:anywhere]">{r.name}</span><span className="text-xs text-muted-foreground">{r.roadsVersion ? 'Road navigation ready' : 'Map only · add streets'} · {r.tileCount} tiles · {formatBytes(r.bytes)} · {new Date(r.savedAt).toLocaleDateString()}</span></button><button onClick={() => remove(r)} disabled={!!progress || !!deleting || upgradingRoads} aria-label={`Delete downloaded map ${r.name}`} className={`${action} shrink-0 text-primary`}><Trash2 className="h-4 w-4" /></button></div>)}
        </section>

      </aside>
    </main>
  </div>;
}
