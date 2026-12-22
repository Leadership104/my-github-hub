/** Resolve public photo URLs on the server; never put the private Places key into returned links. */
export function createPhotoResolver(
  base: string,
  headers: () => Record<string, string>,
  secrets: () => string[],
  request: typeof fetch = fetch,
) {
  const cache = new Map<string, Promise<string | null>>();
  return async function photoUrl(name: string, width = 400): Promise<string | null> {
    const id = `${name}:${width}`;
    const hit = cache.get(id); if (hit) return hit;
    const load = (async () => {
      try {
        const response = await request(`${base}/${name}/media?maxWidthPx=${width}&skipHttpRedirect=true`, { headers: headers() });
        if (!response.ok) return null;
        const media = await response.json();
        if (typeof media.photoUri !== 'string') return null;
        const url = new URL(media.photoUri);
        if (url.protocol !== 'https:' || url.searchParams.has('key') || secrets().some((secret) => secret && media.photoUri.includes(secret))) return null;
        return media.photoUri;
      } catch { return null; }
    })();
    if (cache.size > 1000) cache.clear();
    cache.set(id, load); return load;
  };
}
