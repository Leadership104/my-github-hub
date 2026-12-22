/** Google Maps Platform through the Lovable connector gateway; credentials stay server-side. */
const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";
export const GOOGLE_PLACES_BASE = `${GATEWAY}/places/v1`;
export const GOOGLE_GEOCODE_URL = `${GATEWAY}/maps/api/geocode/json`;

export function googleSecrets(): string[] {
  return [Deno.env.get("LOVABLE_API_KEY") || "", Deno.env.get("GOOGLE_MAPS_API_KEY") || ""].filter(Boolean);
}

export function googleConfigured(): boolean {
  return googleSecrets().length === 2;
}

/** Headers for a gateway call; throws when the Google Maps connection is not linked. */
export function googleHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const lovable = Deno.env.get("LOVABLE_API_KEY");
  const connection = Deno.env.get("GOOGLE_MAPS_API_KEY");
  if (!lovable || !connection) throw new Error("Missing Google Maps connector credentials");
  return { Authorization: `Bearer ${lovable}`, "X-Connection-Api-Key": connection, ...extra };
}
