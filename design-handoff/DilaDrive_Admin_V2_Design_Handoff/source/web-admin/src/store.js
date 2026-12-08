// UI state: session, toasts and the data snapshot. All changes go through the service.
import { createContext, useContext, useSyncExternalStore } from 'react';
export const ForceState = createContext(null); // gallery previews pin one screen to loading/empty/error
import { service } from './services/index.js';

const SESSION = 'diladrive-session-v4';
const readSession = () => { try { return localStorage.getItem(SESSION); } catch { return null; } };
const saved = readSession();
let store = { preview: 'normal', toasts: [], busy: false, adminId: saved === null ? 'a2' : saved || null, data: service.snapshot() };
const listeners = new Set();
function set(patch) {
  store = { ...store, ...patch };
  if ('adminId' in patch) { try { localStorage.setItem(SESSION, patch.adminId || ''); } catch { /* storage unavailable */ } }
  listeners.forEach((l) => l());
}
export const useStore = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => store);
export const adminActor = () => { const a = store.data.admins.find((x) => x.id === store.adminId); return a ? { role: a.role, id: a.id } : { role: 'GUEST' }; };

let toastId = 0;
export function toast(message, tone = 'success') {
  const id = ++toastId;
  set({ toasts: [...store.toasts.slice(-2), { id, message, tone }] });
  setTimeout(() => set({ toasts: store.toasts.filter((t) => t.id !== id) }), 5000);
}
/** Run one operation. `message` is shown only if it succeeded. A second call while busy is ignored. */
export async function act(operation, payload, message, actor = adminActor()) {
  if (store.busy) return { ok: false, error: 'Another action is still in progress.', fields: {} };
  set({ busy: true });
  try {
    const r = await service.execute(operation, payload, actor);
    if (r.ok) { set({ data: service.snapshot() }); if (message) toast(message); }
    else toast(r.error, 'danger');
    return r;
  } catch {
    toast('The request could not be completed. Try again.', 'danger');
    return { ok: false, error: 'Request failed', fields: {} };
  } finally { set({ busy: false }); }
}
export const signIn = (adminId) => set({ adminId, preview: 'normal' });
export const setPreview = (preview) => set({ preview });
export const advanceClock = (minutes) => { service.advanceClock(minutes); set({ data: service.snapshot() }); };
export const resetDemo = () => { service.reset(); set({ data: service.snapshot(), adminId: store.adminId || 'a2', preview: 'normal' }); toast('Demonstration data reset.'); };

const EMPTY = ['customers', 'drivers', 'vehicles', 'bookings', 'assignments', 'trips', 'quotations', 'purchaseOrders', 'invoices', 'receipts', 'notifications'];
/** Data as the screens see it. The "empty" preview hides all records without deleting them. */
export function useData() {
  const { data, preview: live } = useStore(), preview = useContext(ForceState) || live;
  return preview === 'empty' ? { ...data, ...Object.fromEntries(EMPTY.map((k) => [k, []])) } : data;
}
