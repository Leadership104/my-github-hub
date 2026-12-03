// Which interface opens at start-up. "classic" (this app's original look) is the default;
// "wander" is the Kipita Wander Guide look. Stored per device; no sign-in needed to switch.
export type AppInterface = 'classic' | 'wander';
const KEY = 'kipita-interface';
export const INTERFACE_EVENT = 'kipita-interface-changed';

export function getInterface(): AppInterface {
  if (typeof window === 'undefined') return 'classic';
  return window.localStorage.getItem(KEY) === 'wander' ? 'wander' : 'classic';
}
export function setInterface(v: AppInterface) {
  window.localStorage.setItem(KEY, v);
  window.dispatchEvent(new Event(INTERFACE_EVENT));
}
