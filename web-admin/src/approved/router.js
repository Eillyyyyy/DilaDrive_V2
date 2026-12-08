import { createContext, useContext, useSyncExternalStore } from 'react';
export const RouteOverride = createContext(null); // gallery previews pin a route without touching the URL
// Hash routes are plain names such as #booking-b101.
const aliases = { bookings:'booking', assignments:'assignment', trips:'trip', customers:'customer', drivers:'driver', vehicles:'vehicle' };
const documentAliases = { QUOTATION:'quotation', PURCHASE_ORDER:'po', INVOICE:'invoice', RECEIPT:'receipt' };
const parse = () => {
  let hash = '';
  try { hash = location.hash.slice(1); } catch { /* location unavailable */ }
  if (hash === 'settings') hash = 'preferences';
  const [page, record, id] = hash.split('/');
  if (record && aliases[page]) hash = aliases[page] + '-' + record;
  if (page === 'documents' && documentAliases[record]) hash = id && id !== 'new' ? documentAliases[record] + '-' + id :
    record === 'QUOTATION' ? 'quotations' : 'documents';
  const separator = hash.indexOf('-');
  return hash ? { name: separator < 0 ? hash : hash.slice(0,separator), id: separator < 0 ? '' : hash.slice(separator + 1) } :
    { name:'dashboard', id:'' };
};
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
