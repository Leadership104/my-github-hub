# Architecture rules

- AI replies and safety-audit replacements must pass the shared completion check before display; retry length-limited generations so users never receive partial sentences.
- Keep both interfaces inside the same root App, auth provider and shared context; interface selection is a device preference, not a separate login or app. Why: changing looks must preserve session, trips and location.
- Preserve rich trip payloads in trips.trip_data and App-owned kip_trips state; scope device caches by account and sync only after that account has loaded. Why: neither interface may lose bookings or expose another user's trips.
- Reuse the existing safety engine, business account screen, location resolver and favorites store in both interfaces. Why: these are presentation alternatives, not competing datasets or safety ratings.
- Group pages use protected Cloud tables and group_member_names for display names, never broaden profiles access. Why: group membership must not reveal home or profile preferences.
- Both interfaces use places-proxy and shared foodMatching rules for cuisine searches. Why: alternate layouts must not reintroduce irrelevant cuisine results or missed named restaurants.
- Resolve Places photos server-side to public media URLs, rejecting URLs containing private credentials. Why: image links are visible to browsers and must never disclose API keys.

- User shortcut links live in public.user_links with owner-only read/create/update/delete access and render via src/components/MyLinks.tsx on Home; only reflect mutations after confirmed success. Why: shortcuts must persist privately per account without hiding failed edits or deletions.
- Bitcoin ATM lists combine location-restricted places-proxy searches with explicitly identified BTCMap machines, then deduplicate and distance-filter; never substitute worldwide merchants for missing local results. Why: Bitcoin-accepting shops and distant machines must not masquerade as nearby ATMs.
- The app renders without a session; AuthGate shows AuthScreen only on the `kip-show-auth` event (profile menu) or the OAuth consent path, and closes it on `kip-guest-changed` or a new session. Why: sign-in is optional and must never block entry.

- Places category labels, result names, and profile greetings must wrap within flexible mobile layouts rather than truncate or shrink to tiny type. Why: complete words and names must remain readable on narrow phones.

- Offline maps use a shared MapLibre viewer and device tile storage; the generated app-shell worker registers only on published, non-framed sites. Use Terser for production minification. Why: downloads must work without service without caching previews, and esbuild double-minification breaks the map worker.

- Offline navigation uses downloaded OSM node/way topology for walking and driving, with mode access, one-way and node-turn restrictions; avoid unsupported conditional/via-way restrictions and never substitute straight-line routes. Why: display tiles do not encode safe road connections.

- All backend Google Places and Geocoding calls use supabase/functions/_shared/googleMaps.ts, preferring GOOGLE_PLACES_API_KEY and using the linked connection only as backup. Why: honor the owner's credential priority while keeping credentials server-side and place searches available.
