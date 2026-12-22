import { afterEach, expect, test } from "bun:test";
import { googleFetch, googleSecrets } from "./googleMaps";

const original = (globalThis as any).Deno;
afterEach(() => { (globalThis as any).Deno = original; });
function configure(values: Record<string, string>) {
  (globalThis as any).Deno = { env: { get: (name: string) => values[name] } };
}
const credentials = { GOOGLE_PLACES_API_KEY: "test-owner-key", LOVABLE_API_KEY: "test-lovable", GOOGLE_MAPS_API_KEY: "test-connection" };
const base = "https://connector-gateway.lovable.dev/google_maps";

test("owner key is used first, without a connector request", async () => {
  configure(credentials);
  const calls: string[] = [];
  await googleFetch(`${base}/places/v1/places:searchText`, { method: "POST", body: "{}" }, (async (url, init) => {
    calls.push(String(url));
    expect(new Headers(init?.headers).get("X-Goog-Api-Key")).toBe("test-owner-key");
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
    expect(init?.body).toBe("{}");
    return new Response("{}");
  }) as typeof fetch);
  expect(calls).toEqual(["https://places.googleapis.com/v1/places:searchText"]);
  expect(googleSecrets()).toContain("test-owner-key");
});

test("geocoding uses the owner key on the server", async () => {
  configure(credentials);
  await googleFetch(`${base}/maps/api/geocode/json?latlng=1,2`, {}, (async (input) => {
    const url = new URL(String(input));
    expect(url.hostname).toBe("maps.googleapis.com");
    expect(url.searchParams.get("key")).toBe("test-owner-key");
    expect(url.searchParams.get("latlng")).toBe("1,2");
    return new Response("{}");
  }) as typeof fetch);
});

test("a denied owner key falls back to the linked connection without leaking the owner key", async () => {
  configure(credentials);
  let calls = 0;
  const response = await googleFetch(`${base}/places/v1/places:searchNearby`, {}, (async (url, init) => {
    calls++;
    if (calls === 1) return new Response("denied", { status: 403 });
    expect(String(url)).toBe(`${base}/places/v1/places:searchNearby`);
    const headers = new Headers(init?.headers);
    expect(headers.get("X-Connection-Api-Key")).toBe("test-connection");
    expect(headers.has("X-Goog-Api-Key")).toBe(false);
    return new Response("ok");
  }) as typeof fetch);
  expect(calls).toBe(2);
  expect(await response.text()).toBe("ok");
});

test("missing owner key uses the existing connection", async () => {
  configure({ LOVABLE_API_KEY: "test-lovable", GOOGLE_MAPS_API_KEY: "test-connection" });
  await googleFetch(`${base}/places/v1/places/example`, {}, (async (url, init) => {
    expect(String(url)).toBe(`${base}/places/v1/places/example`);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-lovable");
    return new Response("{}");
  }) as typeof fetch);
});