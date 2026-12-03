// Backend for the Wander Guide interface: Google Places search/details/photos,
// local conditions (Open-Meteo + Nominatim), geocoding, official advisories and US crime rates.
// Guests may call it; keys stay server-side.
import { iso3 } from "./iso3.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const KEY = () => Deno.env.get("GOOGLE_PLACES_API_KEY") || "";
const UA = { "User-Agent": "Kipita/2.0 (wildfiredata.com)" };

async function g(path: string, init: RequestInit & { mask?: string } = {}) {
  const headers: Record<string, string> = { "X-Goog-Api-Key": KEY(), "Content-Type": "application/json" };
  if (init.mask) headers["X-Goog-FieldMask"] = init.mask;
  const r = await fetch(`https://places.googleapis.com/v1${path}`, { ...init, headers });
  if (!r.ok) { console.error("places", r.status, await r.text()); throw new Error(`Places ${r.status}`); }
  return r.json();
}
const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && v >= lo && v <= hi;

async function search(b: any) {
  if (!num(b.lat, -90, 90) || !num(b.lng, -180, 180) || typeof b.query !== "string" || !b.query.trim()) return json({ error: "bad input" }, 400);
  const j = await g("/places:searchText", {
    method: "POST",
    mask: "places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.location,places.nationalPhoneNumber,places.photos",
    body: JSON.stringify({ textQuery: b.query.slice(0, 80), pageSize: 20, locationBias: { circle: { center: { latitude: b.lat, longitude: b.lng }, radius: 8000 } } }),
  });
  return json((j.places ?? []).map((p: any) => ({
    id: p.id, name: p.displayName?.text ?? "", address: p.formattedAddress ?? "", rating: p.rating, reviews: p.userRatingCount,
    openNow: p.currentOpeningHours?.openNow, lat: p.location?.latitude, lng: p.location?.longitude,
    phone: p.nationalPhoneNumber, photoName: p.photos?.[0]?.name,
  })));
}

async function photos(b: any) {
  const names: string[] = Array.isArray(b.names) ? b.names.filter((n: unknown) => typeof n === "string" && /^places\/[\w-]+\/photos\/[\w-]+$/.test(n as string)).slice(0, 20) : [];
  const w = Math.min(Math.max(Number(b.width) || 400, 100), 1600);
  const out: Record<string, string> = {};
  await Promise.all(names.map(async (n) => {
    try { const m = await g(`/${n}/media?maxWidthPx=${w}&skipHttpRedirect=true`); if (m.photoUri) out[n] = m.photoUri; } catch { /* optional */ }
  }));
  return json(out);
}

async function details(b: any) {
  if (typeof b.id !== "string" || !/^[A-Za-z0-9_-]{1,300}$/.test(b.id)) return json({ error: "bad id" }, 400);
  const p = await g(`/places/${b.id}`, { mask: "id,displayName,formattedAddress,nationalPhoneNumber,websiteUri,googleMapsUri,rating,userRatingCount,regularOpeningHours.weekdayDescriptions,currentOpeningHours.openNow,location,photos,reviews,editorialSummary" });
  return json({
    id: p.id, name: p.displayName?.text, address: p.formattedAddress, phone: p.nationalPhoneNumber, website: p.websiteUri,
    mapsUrl: p.googleMapsUri, rating: p.rating, reviewsCount: p.userRatingCount, openNow: p.currentOpeningHours?.openNow,
    hours: p.regularOpeningHours?.weekdayDescriptions ?? [], summary: p.editorialSummary?.text,
    lat: p.location?.latitude, lng: p.location?.longitude,
    photoRefs: (p.photos ?? []).slice(0, 4).map((ph: any) => ({ name: ph.name, attribution: ph.authorAttributions?.[0]?.displayName ?? "" })),
    reviews: (p.reviews ?? []).slice(0, 5).map((r: any) => ({ author: r.authorAttribution?.displayName ?? "Guest", rating: r.rating, text: r.text?.text ?? "", when: r.relativePublishTimeDescription ?? "" })),
  });
}

const WMO: Record<number, string> = { 0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow", 80: "Rain showers", 81: "Rain showers", 82: "Heavy showers", 95: "Thunderstorm", 96: "Thunderstorm", 99: "Thunderstorm" };
const aqiCat = (a: number) => a <= 50 ? "Good" : a <= 100 ? "Moderate" : a <= 150 ? "Unhealthy for sensitive groups" : a <= 200 ? "Unhealthy" : a <= 300 ? "Very unhealthy" : "Hazardous";

async function conditions(b: any) {
  if (!num(b.lat, -90, 90) || !num(b.lng, -180, 180)) return json({ error: "bad input" }, 400);
  const { lat, lng } = b;
  const [geo, wx, air] = await Promise.all([
    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`, { headers: UA }).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,surface_pressure,visibility,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&forecast_days=7&timezone=auto`).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi`).then((r) => r.ok ? r.json() : null).catch(() => null),
  ]);
  let a = geo?.address ?? {};
  let display = geo?.display_name as string | undefined;
  if (!a.country_code) {
    // Fallback reverse geocoder when OpenStreetMap is rate-limited.
    const bd = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`).then((r) => r.ok ? r.json() : null).catch(() => null);
    if (bd?.countryCode) {
      a = { city: bd.city || bd.locality, country: bd.countryName, country_code: String(bd.countryCode).toLowerCase(), state: bd.principalSubdivision, "ISO3166-2-lvl4": bd.principalSubdivisionCode, postcode: bd.postcode };
      display = [bd.locality || bd.city, bd.principalSubdivision, bd.postcode, bd.countryName].filter(Boolean).join(", ");
    }
  }
  const iso = (a["ISO3166-2-lvl4"] as string | undefined)?.split("-")[1];
  const c = wx?.current; const d = wx?.daily;
  const aqi = air?.current?.us_aqi;
  return json({
    address: display, city: a.city ?? a.town ?? a.village ?? a.county, country: a.country,
    countryCode: a.country_code?.toUpperCase(), state: a.country_code === "us" ? iso : a.state, postalCode: a.postcode,
    weather: c ? {
      temp: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), text: WMO[c.weather_code] ?? "—", code: c.weather_code,
      humidity: c.relative_humidity_2m, windKmh: c.wind_speed_10m, pressure: c.surface_pressure,
      visibilityKm: c.visibility != null ? c.visibility / 1000 : undefined, precip: c.precipitation_probability ?? 0,
      min: d?.temperature_2m_min?.[0], max: d?.temperature_2m_max?.[0], summary: WMO[d?.weather_code?.[0]] ?? undefined,
      sunrise: d?.sunrise?.[0], sunset: d?.sunset?.[0],
    } : null,
    airQuality: typeof aqi === "number" ? { aqi: Math.round(aqi), category: aqiCat(aqi) } : null,
    forecast: (d?.time ?? []).map((t: string, i: number) => ({
      date: `${Number(t.slice(8, 10))}/${Number(t.slice(5, 7))}`, high: Math.round(d.temperature_2m_max[i]), low: Math.round(d.temperature_2m_min[i]),
      text: WMO[d.weather_code[i]] ?? "—", code: d.weather_code[i],
    })),
  });
}

async function geocode(b: any) {
  const q = typeof b.address === "string" ? b.address.trim().slice(0, 120) : "";
  if (q.length < 2) return json(null);
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, { headers: UA });
  const j = r.ok ? await r.json() : [];
  const h = j?.[0];
  return json(h ? { lat: Number(h.lat), lng: Number(h.lon), label: h.display_name } : null);
}

let feedCache: { at: number; feed: any[] } | null = null;
function sections(html: string) {
  const parts = html.split(/<h[45][^>]*>([\s\S]*?)<\/h[45]>/i);
  const out: { title: string; content: string }[] = [];
  if (parts[0]?.replace(/<[^>]+>/g, "").trim()) out.push({ title: "Summary", content: parts[0] });
  for (let i = 1; i < parts.length; i += 2) out.push({ title: (parts[i] ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 200) || "Details", content: parts[i + 1] ?? "" });
  return out.slice(0, 40);
}
async function advisory(b: any) {
  const cc = typeof b.country === "string" && /^[A-Z]{2}$/.test(b.country) ? b.country : null;
  if (!cc) return json({ report: null, error: "Location is not available yet." });
  if (cc === "US") return json({ report: null, error: "Travel advisories do not apply within the United States. Check local safety information instead." });
  try {
    if (!feedCache || Date.now() - feedCache.at > 3600_000) {
      const r = await fetch("https://cadataapi.state.gov/api/TravelAdvisories", { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`feed ${r.status}`);
      feedCache = { at: Date.now(), feed: await r.json() };
    }
    const code = iso3[cc]?.toLowerCase();
    const item = code && feedCache.feed.find((x: any) => String(x.Link ?? "").toLowerCase().includes(`destination.${code}.html`));
    if (!item) return json({ report: null, error: "No detailed advisory is available for this country." });
    const m = String(item.Title).match(/Level\s*([1-4])/i);
    return json({ report: { title: item.Title, level: m ? Number(m[1]) : null, updated: item.Updated ?? item.Published ?? null, link: item.Link, sections: sections(String(item.Summary ?? "")) }, error: null });
  } catch (e) { console.error(e); return json({ report: null, error: "The detailed advisory could not be loaded. Please try again." }); }
}

const OFFENSES = [["BUR", "Burglary"], ["MVT", "Motor Vehicle Theft"], ["LAR", "Theft"], ["RPE", "Rape"], ["HOM", "Murder"], ["ROB", "Robbery"], ["ASS", "Aggravated Assault"]];
const crimeCache = new Map<string, { at: number; v: unknown }>();
async function crime(b: any) {
  const st = typeof b.state === "string" && /^[A-Z]{2}$/.test(b.state) ? b.state : null;
  const key = Deno.env.get("FBI_CDE_API_KEY");
  if (!st || !key) return json({ stats: null });
  const hit = crimeCache.get(st);
  if (hit && Date.now() - hit.at < 12 * 3600_000) return json({ stats: hit.v });
  const rate = async (code: string, year: number) => {
    const r = await fetch(`https://api.usa.gov/crime/fbi/cde/summarized/state/${st}/${code}?from=01-${year}&to=12-${year}&API_KEY=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { state: null, national: null };
    const rates = (await r.json())?.offenses?.rates ?? {};
    const sum = (s?: Record<string, number | null>) => { const v = Object.values(s ?? {}).filter((n): n is number => typeof n === "number"); return v.length >= 12 ? Math.round(v.reduce((a, c) => a + c, 0) * 10) / 10 : null; };
    const names = Object.keys(rates).filter((k) => !/clearance/i.test(k));
    const nat = names.find((k) => /united states/i.test(k)); const s = names.find((k) => k !== nat);
    return { state: sum(s ? rates[s] : undefined), national: sum(nat ? rates[nat] : undefined) };
  };
  try {
    const now = new Date().getFullYear();
    for (const year of [now - 1, now - 2, now - 3]) {
      const rows = await Promise.all(OFFENSES.map(async ([c, label]) => ({ label, ...(await rate(c, year)) })));
      if (rows.some((r) => r.state !== null)) { const v = { year, rows }; crimeCache.set(st, { at: Date.now(), v }); return json({ stats: v }); }
    }
  } catch (e) { console.error(e); }
  return json({ stats: null });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const b = await req.json().catch(() => ({}));
    switch (b.action) {
      case "search": return await search(b);
      case "photos": return await photos(b);
      case "details": return await details(b);
      case "conditions": return await conditions(b);
      case "geocode": return await geocode(b);
      case "advisory": return await advisory(b);
      case "crime": return await crime(b);
      default: return json({ error: "unknown action" }, 400);
    }
  } catch (e) { console.error(e); return json({ error: "Service unavailable" }, 502); }
});
