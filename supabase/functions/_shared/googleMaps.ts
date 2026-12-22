/** Use only the owner's Google API key on the server; never route through the Lovable Google connector. */
export const GOOGLE_PLACES_BASE = "https://places.googleapis.com/v1";
export const GOOGLE_GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json";

function googleKey(): string {
  const key = Deno.env.get("GOOGLE_PLACES_API_KEY");
  if (!key) throw new Error("Missing GOOGLE_PLACES_API_KEY");
  return key;
}

export function googleSecrets(): string[] {
  return [Deno.env.get("GOOGLE_PLACES_API_KEY") || ""].filter(Boolean);
}

export function googleConfigured(): boolean {
  return Boolean(Deno.env.get("GOOGLE_PLACES_API_KEY"));
}

/** Non-provider headers; googleFetch attaches GOOGLE_PLACES_API_KEY on the server. */
export function googleHeaders(extra: Record<string, string> = {}): Record<string, string> {
  googleKey();
  return extra;
}

export async function googleFetch(input: string | URL | Request, init: RequestInit = {}, request: typeof fetch = fetch): Promise<Response> {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.hostname !== "places.googleapis.com" && url.hostname !== "maps.googleapis.com") {
    throw new Error("Unsupported Google request URL");
  }
  const key = googleKey();
  const headers = new Headers(init.headers);
  headers.delete("Authorization");
  headers.delete("X-Connection-Api-Key");
  if (url.hostname === "maps.googleapis.com") url.searchParams.set("key", key);
  else headers.set("X-Goog-Api-Key", key);
  return request(url, { ...init, headers });
}
