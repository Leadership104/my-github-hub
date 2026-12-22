import { afterEach, expect, test } from "bun:test";
import { GOOGLE_GEOCODE_URL, GOOGLE_PLACES_BASE, googleConfigured, googleFetch, googleSecrets } from "./googleMaps";

const original = (globalThis as any).Deno;
afterEach(() => { (globalThis as any).Deno = original; });
function configure(values: Record<string, string>) {
  (globalThis as any).Deno = { env: { get: (name: string) => values[name] } };
}

test("places requests go directly to Google with the owner key", async () => {
  configure({ GOOGLE_PLACES_API_KEY: "test-owner-key" });
  const calls: string[] = [];
  await googleFetch(`${GOOGLE_PLACES_BASE}/places:searchText`, { method: "POST", body: "{}" }, (async (url, init) => {
    calls.push(String(url));
    expect(new Headers(init?.headers).get("X-Goog-Api-Key")).toBe("test-owner-key");
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
    expect(new Headers(init?.headers).has("X-Connection-Api-Key")).toBe(false);
    expect(init?.body).toBe("{}");
    return new Response("{}");
  }) as typeof fetch);
  expect(calls).toEqual(["https://places.googleapis.com/v1/places:searchText"]);
  expect(googleSecrets()).toEqual(["test-owner-key"]);
  expect(googleConfigured()).toBe(true);
});

test("geocoding uses the owner key on the server", async () => {
  configure({ GOOGLE_PLACES_API_KEY: "test-owner-key" });
  await googleFetch(`${GOOGLE_GEOCODE_URL}?latlng=1,2`, {}, (async (input) => {
    const url = new URL(String(input));
    expect(url.hostname).toBe("maps.googleapis.com");
    expect(url.searchParams.get("key")).toBe("test-owner-key");
    expect(url.searchParams.get("latlng")).toBe("1,2");
    return new Response("{}");
  }) as typeof fetch);
});

test("a denied owner key returns the Google response without falling back to a connector", async () => {
  configure({ GOOGLE_PLACES_API_KEY: "test-owner-key", LOVABLE_API_KEY: "test-lovable", GOOGLE_MAPS_API_KEY: "test-connection" });
  let calls = 0;
  const response = await googleFetch(`${GOOGLE_PLACES_BASE}/places:searchNearby`, {}, (async () => {
    calls++;
    return new Response("denied", { status: 403 });
  }) as typeof fetch);
  expect(calls).toBe(1);
  expect(response.status).toBe(403);
});

test("missing owner key fails instead of using a connector", async () => {
  configure({ LOVABLE_API_KEY: "test-lovable", GOOGLE_MAPS_API_KEY: "test-connection" });
  expect(googleConfigured()).toBe(false);
  await expect(googleFetch(`${GOOGLE_PLACES_BASE}/places/example`)).rejects.toThrow("Missing GOOGLE_PLACES_API_KEY");
});