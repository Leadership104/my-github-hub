import { createPhotoResolver } from "./photos.ts";
import { GOOGLE_GEOCODE_URL, GOOGLE_PLACES_BASE, googleHeaders, googleSecrets, googleFetch } from "../_shared/googleMaps.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};


/* ── Field mask shared across search endpoints ── */
const SEARCH_FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.photos",
  "places.currentOpeningHours",
  "places.websiteUri",
  "places.internationalPhoneNumber",
  "places.types",
  "places.primaryTypeDisplayName",
  "places.googleMapsUri",
  "places.editorialSummary",
  "places.reviews",
].join(",");

const DETAIL_FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "location",
  "rating",
  "userRatingCount",
  "priceLevel",
  "photos",
  "currentOpeningHours",
  "websiteUri",
  "internationalPhoneNumber",
  "reviews",
  "types",
  "primaryTypeDisplayName",
  "googleMapsUri",
  "editorialSummary",
].join(",");

/* ── Nearby Search (New) ──
 * Default ranks strictly by DISTANCE so the closest results come back first.
 * Google's default (POPULARITY/relevance) blends rating + recency of reviews,
 * which causes the app to skip closer locations in favor of better-reviewed
 * ones further away. Distance-first is what users expect for gas, ATMs, etc.
 */
async function nearbySearch(
  lat: number,
  lng: number,
  type: string,
  radius = 3500,
  maxResults = 20,
  rankBy: "DISTANCE" | "POPULARITY" = "DISTANCE",
) {
  const body: Record<string, unknown> = {
    includedTypes: [type],
    maxResultCount: Math.min(maxResults, 20),
    rankPreference: rankBy,
    locationRestriction: {
      circle: { center: { latitude: lat, longitude: lng }, radius },
    },
  };

  const res = await googleFetch(
    `${GOOGLE_PLACES_BASE}/places:searchNearby`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...googleHeaders(),
        "X-Goog-FieldMask": SEARCH_FIELDS,
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const err = await res.text();
    console.error(`Google Places nearby ${res.status}:`, err);
    return { places: [], _debug: { status: res.status, error: err } };
  }

  return res.json();
}

/* ── Text Search (New) ──
 * Uses a coordinate radius bias by default, not a city/ZIP hard boundary. This
 * lets cross-border nearby places (Arlington → DC, boroughs, suburbs, etc.)
 * still surface while keeping results anchored around the user's real position.
 */
async function textSearch(query: string, lat?: number, lng?: number, radius = 12000, strict = false) {
  const textQuery = (query || "").trim();
  if (!textQuery) return { places: [] };
  const body: Record<string, unknown> = { textQuery, maxResultCount: 20 };
  if (typeof lat === "number" && typeof lng === "number" && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    const r = Math.min(Math.max(radius || 12000, 1500), 50000);
    if (strict) {
      const dLat = r / 111320; // meters per degree lat
      const dLng = r / (111320 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
      body.locationRestriction = {
        rectangle: {
          low:  { latitude: lat - dLat, longitude: lng - dLng },
          high: { latitude: lat + dLat, longitude: lng + dLng },
        },
      };
    } else {
      body.locationBias = {
        circle: { center: { latitude: lat, longitude: lng }, radius: r },
      };
    }
  }

  const res = await googleFetch(
    `${GOOGLE_PLACES_BASE}/places:searchText`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...googleHeaders(),
        "X-Goog-FieldMask": SEARCH_FIELDS,
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const err = await res.text();
    console.warn(`Google Places text search ${res.status}:`, err);
    return { places: [] };
  }

  return res.json();
}

/* ── Place Details (New) ── */
async function placeDetails(placeId: string) {
  const res = await googleFetch(
    `${GOOGLE_PLACES_BASE}/places/${placeId}`,
    {
      headers: {
        ...googleHeaders(),
        "X-Goog-FieldMask": DETAIL_FIELDS,
      },
    }
  );

  if (!res.ok) {
    const err = await res.text();
    console.warn(`Google Places details ${res.status}:`, err);
    return null;
  }

  return res.json();
}

/* ── Photo URL builder ── */
const photoUrl = createPhotoResolver(GOOGLE_PLACES_BASE, googleHeaders, googleSecrets, googleFetch);

/* ── Extract closing time from opening hours periods ── */
function extractClosingTime(openingHours: any): string | null {
  if (!openingHours?.periods) return null;
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=Sun
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  for (const period of openingHours.periods) {
    if (period.open?.day === dayOfWeek && period.close) {
      const openMin = (period.open.hour || 0) * 60 + (period.open.minute || 0);
      const closeMin = (period.close.hour || 0) * 60 + (period.close.minute || 0);
      const adjustedClose = closeMin <= openMin ? closeMin + 1440 : closeMin;
      if (currentMinutes >= openMin && currentMinutes < adjustedClose) {
        const h = period.close.hour ?? 0;
        const m = period.close.minute ?? 0;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
      }
    }
  }
  return null;
}

/* ── Normalize response for frontend ── */
async function normalizePlaces(data: any) {
  const places = data.places || [];
  return Promise.all(places.map(async (p: any) => ({
    placeId: p.id,
    name: p.displayName?.text || "Unknown",
    address: p.formattedAddress || "",
    lat: p.location?.latitude,
    lng: p.location?.longitude,
    rating: p.rating || null,
    reviewCount: p.userRatingCount || 0,
    priceLevel: p.priceLevel || null,
    photoUrl: p.photos?.[0]?.name ? await photoUrl(p.photos[0].name) : null,
    photos: (await Promise.all((p.photos || []).slice(0, 3).map((ph: any) => photoUrl(ph.name)))).filter(Boolean),
    openNow: p.currentOpeningHours?.openNow ?? null,
    closingTime: extractClosingTime(p.currentOpeningHours),
    hours: p.currentOpeningHours?.weekdayDescriptions || [],
    phone: p.internationalPhoneNumber || null,
    website: p.websiteUri || null,
    types: p.types || [],
    typeLabel: p.primaryTypeDisplayName?.text || null,
    mapsUrl: p.googleMapsUri || null,
    reviews: (p.reviews || []).slice(0, 5).map((r: any) => ({
      author: r.authorAttribution?.displayName || "Anonymous",
      rating: r.rating,
      text: r.text?.text || "",
      time: r.relativePublishTimeDescription || "",
      photoUrl: r.authorAttribution?.photoUri || null,
    })),
    summary: p.editorialSummary?.text || null,
    source: "Google Places",
  })));
}

/* ── Category to Google Places type mapping ── */
const CATEGORY_TYPE_MAP: Record<string, string> = {
  food: "restaurant",
  restaurant: "restaurant",
  cafe: "cafe",
  coffee: "cafe",
  hotel: "hotel",
  lodging: "hotel",
  shop: "shopping_mall",
  shopping: "shopping_mall",
  mall: "shopping_mall",
  grocery: "grocery_or_supermarket",
  supermarket: "grocery_or_supermarket",
  transport: "transit_station",
  transit: "transit_station",
  subway: "subway_station",
  bus: "bus_station",
  airport: "airport",
  gym: "gym",
  fitness: "gym",
  beach: "tourist_attraction",
  attraction: "tourist_attraction",
  attractions: "tourist_attraction",
  museum: "museum",
  park: "park",
  nightlife: "bar",
  bar: "bar",
  club: "night_club",
  lounge: "bar",
  atm: "atm",
  bank: "bank",
  hospital: "hospital",
  pharmacy: "pharmacy",
  drugstore: "pharmacy",
  clinic: "doctor",
  doctor: "doctor",
  dentist: "dentist",
  embassy: "embassy",
  police: "police",
  gas: "gas_station",
  fuel: "gas_station",
  petrol: "gas_station",
  ev: "electric_vehicle_charging_station",
  charging: "electric_vehicle_charging_station",
  coworking: "library",
  library: "library",
  spa: "spa",
  salon: "hair_care",
  laundry: "laundry",
  post: "post_office",
  parking: "parking",
};

/* ── CoinMap proxy (bypasses CORS) ── */
async function coinmapVenues(lat: number, lng: number) {
  const r = 0.15;
  const url = `https://coinmap.org/api/v1/venues/?lat1=${lat - r}&lat2=${lat + r}&lon1=${lng - r}&lon2=${lng + r}`;
  const res = await fetch(url);
  if (!res.ok) { console.warn(`CoinMap ${res.status}`); return []; }
  const data = await res.json();
  return (data.venues || []).slice(0, 50).map((v: any) => ({
    placeId: `coinmap-${v.id}`,
    name: v.name || "BTC Venue",
    address: "",
    lat: v.lat,
    lng: v.lon,
    rating: null, reviewCount: 0, priceLevel: null,
    photoUrl: null, photos: [], openNow: null, closingTime: null, hours: [],
    phone: null,
    website: v.website || null,
    types: ["bitcoin_merchant"],
    typeLabel: v.category || "Bitcoin Merchant",
    mapsUrl: null, reviews: [], summary: null,
    source: "CoinMap.org ✓",
    btcVerified: true,
  }));
}

async function requireUser(req: Request): Promise<Response | null> {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const r = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: anon } });
    if (!r.ok) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const u = await r.json();
    if (!u?.id) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    return null;
  } catch {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Public proxy: no user auth required. Google key stays server-side.



  try {
    // Support both POST JSON body and GET query params
    let params: Record<string, any> = {};
    if (req.method === "GET") {
      const url = new URL(req.url);
      url.searchParams.forEach((v, k) => { params[k] = v; });
      if (params.mode && !params.action) params.action = params.mode;
    } else {
      const text = await req.text();
      params = text ? JSON.parse(text) : {};
      const url = new URL(req.url);
      url.searchParams.forEach((v, k) => { if (!(k in params)) params[k] = v; });
      if (params.mode && !params.action) params.action = params.mode;
    }

    const action = params.action;
    const lat: number = params.lat !== undefined ? Number(params.lat) : NaN;
    const lng: number = params.lng !== undefined ? Number(params.lng) : NaN;
    const radius: number = params.radius !== undefined ? Number(params.radius) : 3500;
    const type = params.type;
    const query = params.query;
    const placeId = params.placeId;
    const category = params.category;
    const strict = params.strict === true || params.strict === "true";
    const rankByRaw = (params.rankBy || params.rank || "").toString().toUpperCase();
    const rankBy: "DISTANCE" | "POPULARITY" =
      rankByRaw === "POPULARITY" ? "POPULARITY" : "DISTANCE";

    let result: any;

    switch (action) {
      case "nearby": {
        const googleType = category
          ? CATEGORY_TYPE_MAP[category] || category
          : type || "restaurant";
        const data = await nearbySearch(lat, lng, googleType, radius, 20, rankBy);
        result = await normalizePlaces(data);
        break;
      }
      case "search": {
        const data = await textSearch(query, lat, lng, radius, strict);
        result = await normalizePlaces(data);
        break;
      }
      case "details": {
        const data = await placeDetails(placeId);
        result = data ? (await normalizePlaces({ places: [data] }))[0] : null;
        break;
      }
      case "identify": {
        // Ultra-tight progressive search to identify which establishment the user is inside.
        // Tries radii 25m → 75m → 150m → 300m, returns as soon as results found, ranked by distance.
        const identifyRadii = [25, 75, 150, 300];
        const identifyTypes = ["restaurant", "cafe", "bar", "bakery", "meal_takeaway", "meal_delivery"];
        let identifyResult: any[] = [];
        for (const r of identifyRadii) {
          const body = {
            includedTypes: identifyTypes,
            maxResultCount: 5,
            locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: r } },
            rankPreference: "DISTANCE",
          };
          const res = await googleFetch(`${GOOGLE_PLACES_BASE}/places:searchNearby`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...googleHeaders(),
              "X-Goog-FieldMask": SEARCH_FIELDS,
            },
            body: JSON.stringify(body),
          });
          if (!res.ok) continue;
          const data = await res.json();
          const places = await normalizePlaces(data);
          if (places.length > 0) { identifyResult = places; break; }
        }
        result = identifyResult;
        break;
      }
      case "coinmap": {
        result = await coinmapVenues(lat, lng);
        break;
      }
      case "geocode": {
        // Reverse geocode lat/lng to precise street address via Google Geocoding API.
        const url = `${GOOGLE_GEOCODE_URL}?latlng=${lat},${lng}`;
        const r = await googleFetch(url, { headers: googleHeaders() });
        if (!r.ok) { result = { error: `geocode ${r.status}` }; break; }
        const data = await r.json();
        const first = (data.results || [])[0];
        if (!first) { result = { error: "no results" }; break; }
        const comps: any[] = first.address_components || [];
        const findComp = (t: string) => comps.find((c) => (c.types || []).includes(t));
        const city =
          findComp("locality")?.long_name ||
          findComp("postal_town")?.long_name ||
          findComp("sublocality")?.long_name ||
          findComp("administrative_area_level_2")?.long_name ||
          findComp("administrative_area_level_1")?.long_name || "";
        const state = findComp("administrative_area_level_1")?.short_name || "";
        const countryCode = findComp("country")?.short_name?.toUpperCase() || "";
        result = {
          formattedAddress: first.formatted_address || "",
          city,
          state,
          countryCode,
          lat: first.geometry?.location?.lat ?? lat,
          lng: first.geometry?.location?.lng ?? lng,
        };
        break;
      }
      default:
        return new Response(
          JSON.stringify({ error: "Invalid action. Use: nearby, search, details, coinmap" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("places-proxy error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
