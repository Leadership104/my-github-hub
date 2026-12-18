/** The only registrar for the generated app-shell worker. Preview must never cache the app. */
export function offlineRegistrationAllowed(hostname: string, prod: boolean, framed: boolean, search: string): boolean {
  const host = hostname.toLowerCase();
  if (!prod || framed || new URLSearchParams(search).get('sw') === 'off') return false;
  if (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host)) return false;
  if (/^project--.+-dev\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host)) return false;
  if (['lovableproject.com', 'lovableproject-dev.com', 'beta.lovable.dev'].some(d => host === d || host.endsWith(`.${d}`))) return false;
  return true;
}
export async function registerOfflineApp(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  if (!offlineRegistrationAllowed(location.hostname, import.meta.env.PROD, window.self !== window.top, location.search)) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.filter(r => [r.active, r.waiting, r.installing].some(w => w && new URL(w.scriptURL).pathname === '/sw.js')).map(r => r.unregister()));
    return;
  }
  const { registerSW } = await import('virtual:pwa-register');
  registerSW({ immediate: true, onRegisteredSW: async (_url, registration) => {
    if (!registration) return;
    // Make the first page available even before the worker controls its first navigation.
    try {
      const cache = await caches.open('kipita-pages');
      await cache.add(new Request('/', { cache: 'reload' }));
    } catch { /* next successful navigation will populate it */ }
  } });
}
export async function offlineAppReady(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return false;
  const regs = await navigator.serviceWorker.getRegistrations();
  const active = regs.some(r => r.active && new URL(r.active.scriptURL).pathname === '/sw.js');
  if (!active) return false;
  const cache = await caches.open('kipita-pages');
  return !!await cache.match('/');
}
