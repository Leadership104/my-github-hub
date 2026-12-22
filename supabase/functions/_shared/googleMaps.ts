/** Prefer the owner's Google key; retain the linked connection as a server-only backup. */
const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";
export const GOOGLE_PLACES_BASE = `${GATEWAY}/places/v1`;
export const GOOGLE_GEOCODE_URL = `${GATEWAY}/maps/api/geocode/json`;

export function googleSecrets(): string[] {
  return [Deno.env.get("GOOGLE_PLACES_API_KEY") || "", Deno.env.get("LOVABLE_API_KEY") || "", Deno.env.get("GOOGLE_MAPS_API_KEY") || ""].filter(Boolean);
}

export function googleConfigured(): boolean {
  return Boolean(Deno.env.get("GOOGLE_PLACES_API_KEY") || (Deno.env.get("LOVABLE_API_KEY") && Deno.env.get("GOOGLE_MAPS_API_KEY")));
}

/** Non-provider headers; googleFetch selects and adds the appropriate credentials. */
export function googleHeaders(extra: Record<string, string> = {}): Record<string, string> {
  if (!googleConfigured()) throw new Error("Missing Google Maps credentials");
  return extra;
}

export async function googleFetch(input: string | URL | Request, init: RequestInit = {}, request: typeof fetch = fetch): Promise<Response> {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (!url.href.startsWith(`${GATEWAY}/`)) throw new Error("Unsupported Google request URL");
  const key = Deno.env.get("GOOGLE_PLACES_API_KEY");
  const lovable = Deno.env.get("LOVABLE_API_KEY");
  const connection = Deno.env.get("GOOGLE_MAPS_API_KEY");
  const backupAvailable = Boolean(lovable && connection);
  if (key) {
    const direct = new URL(url.href.replace(`${GATEWAY}/places/v1`, "https://places.googleapis.com/v1").replace(GATEWAY, "https://maps.googleapis.com"));
    const headers = new Headers(init.headers);
    headers.delete("Authorization");
    headers.delete("X-Connection-Api-Key");
    if (direct.hostname === "maps.googleapis.com") direct.searchParams.set("key", key);
    else headers.set("X-Goog-Api-Key", key);
    try {
      const response = await request(direct, { ...init, headers });
      if (!backupAvailable || ![401, 403, 429].includes(response.status) && response.status < 500) return response;
      console.warn(`Google key request failed [${response.status}]; using the linked backup.`);
    } catch (error) {
      if (!backupAvailable || init.signal?.aborted) throw error;
      console.warn("Google key request unavailable; using the linked backup.");
    }
  }
  if (!backupAvailable) throw new Error("Missing Google Maps credentials");
  const headers = new Headers(init.headers);
  headers.delete("X-Goog-Api-Key");
  headers.set("Authorization", `Bearer ${lovable}`);
  headers.set("X-Connection-Api-Key", connection!);
  return request(url, { ...init, headers });
}
