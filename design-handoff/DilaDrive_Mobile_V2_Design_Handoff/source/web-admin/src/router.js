import { createContext, useContext, useSyncExternalStore } from 'react';
export const RouteOverride = createContext(null); // gallery previews pin a route without touching the URL
// Hash routes are plain names such as #booking-b101.
const parse = () => { let h = ''; try { h = location.hash.slice(1); } catch { /* ignore */ } const i = h.indexOf('-'); return h ? { name: i < 0 ? h : h.slice(0, i), id: i < 0 ? '' : h.slice(i + 1) } : { name: 'dashboard', id: '' }; };
let route = parse();
const listeners = new Set();
const emit = () => { listeners.forEach((l) => l()); try { window.scrollTo(0, 0); } catch { /* ignore */ } };
try { window.addEventListener('hashchange', () => { const n = parse(); if (n.name !== route.name || n.id !== route.id) { route = n; emit(); } }); } catch { /* ignore */ }
export function go(target) {
  const i = target.indexOf('-');
  route = { name: i < 0 ? target : target.slice(0, i), id: i < 0 ? '' : target.slice(i + 1) };
  try { history.replaceState(null, '', `#${target}`); } catch { /* frame may refuse */ }
  emit();
}
export const useRoute = () => { const live = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => route); return useContext(RouteOverride) || live; };
