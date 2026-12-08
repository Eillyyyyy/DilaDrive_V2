import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../auth/session.jsx';
import { useVisiblePolling } from '../hooks/useVisiblePolling.js';
import { useRoute } from './router.js';
import { loadSnapshot } from './services/api/read.js';
import { execute } from './services/api/write.js';

const Store = createContext(null);
const EMPTY = { now: Date.now(), admins: [], customers: [], drivers: [], vehicles: [], bookings: [], assignments: [],
  trips: [], quotations: [], purchaseOrders: [], invoices: [], receipts: [], notifications: [],
  pricing: { categories: [], history: [] } };
let active;
export function StoreProvider({ children }) {
  const session = useSession();
  const { api, profile } = session;
  const route = useRoute();
  const [data, setData] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [options, setOptions] = useState(null);
  const current = useRef(null);
  const write = useRef(false);
  const scope = useMemo(() => ({ api, accountId: profile?.id }), [api, profile?.id]);
  current.current = scope;
  const refresh = () => { setError(null); setRevision(n => n + 1); };
  useEffect(() => {
    setData(EMPTY); setError(null); setOptions(null);
  }, [scope]);
  useEffect(() => {
    if (!profile) return;
    const controller = new AbortController();
    loadSnapshot(api, profile, controller.signal).then(
      result => { if (!controller.signal.aborted && current.current === scope) setData(result); },
      failure => { if (!controller.signal.aborted && current.current === scope) setError(failure); });
    return () => controller.abort();
  }, [scope, profile, revision]);
  const bookingId = route.name === 'verify' || route.name === 'assignment'
    ? (data.assignments.find(item => item.id === route.id)?.bookingId ?? route.id) : null;
  useEffect(() => {
    if (!profile || !bookingId || !data.bookings.some(b => b.id === bookingId && ['PENDING','ASSIGNED','IN_PROGRESS'].includes(b.status))) return;
    const controller = new AbortController();
    api('/bookings/' + bookingId + '/replacement-resources', {signal:controller.signal})
      .then(value => { if (!controller.signal.aborted) setOptions({ ...value, bookingId }); })
      .catch(failure => { if (!controller.signal.aborted) setOptions({ bookingId, resources: [], error: failure.message }); });
    return () => controller.abort();
  }, [api, profile, bookingId, data.bookings]);
  useVisiblePolling(() => {
    if (!profile) return;
    api('/notifications/unread-count').then(result => {
      if (current.current !== scope) return;
      const unread = data.notifications.filter(item => !item.readBy.includes(profile.id)).length;
      if (result.unreadCount !== unread) refresh();
    }).catch(() => {});
  }, 60000);
  const withOptions = { ...data, now: Date.now(), replacements: options?.bookingId === bookingId ? options : null };
  function notify(message, tone = 'success') {
    const id = crypto.randomUUID();
    setToasts(old => [...old.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts(old => old.filter(t => t.id !== id)), 5000);
  }
  active = {
    api, notify, logout: session.logout,
    async act(operation, payload, message) {
      if (!profile || write.current) return { ok:false, error:'Another action is in progress.', fields:{} };
      write.current = true; setBusy(true);
      try {
        const result = await execute(api, withOptions, operation, payload);
        if (current.current === scope) {
          if (operation !== 'previewCharges') {
            refresh();
          }
          if (message) notify(message);
        }
        return {ok:true, result};
      } catch (failure) {
        if (current.current === scope) {
          notify(failure.message, 'danger');
          if (failure.status === 409) refresh();
        }
        const fields = Object.fromEntries((failure.problem?.errors || []).filter(e => e.field).map(e => [e.field.split('.').at(-1), e.message || 'Check this value.']));
        return {ok:false, error:failure.message, fields};
      } finally { write.current = false; setBusy(false); }
    },
  };
  const adminId = profile?.id ?? null;
  const profileLoaded = data.admins.some(a => a.id === adminId);
  const shown = profileLoaded ? withOptions : { ...EMPTY, admins: profile ? [{ ...profile, name: profile.fullName, active:true }] : [] };
  const preview = session.profileError || error ? 'error' : profile && !profileLoaded ? 'loading' : 'normal';
  return React.createElement(Store.Provider, {value:{ ...session, data: shown, adminId, preview, busy, toasts,
    retry: session.profileError ? session.retryProfile : refresh }}, children);
}
export const useStore = () => useContext(Store);
export const useData = () => useStore().data;
export const act = (...args) => active.act(...args);
export const toast = (...args) => active.notify(...args);
export const signIn = () => active.logout();
export const readFile = (path) => active.api(path, { binary:'withHeaders' });
export async function download(path, fallback) {
  try {
    const { blob, disposition } = await readFile(path);
    const href = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = href;
    link.download = /filename="?([^";]+)/i.exec(disposition || '')?.[1] || fallback;
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  } catch (failure) { toast(failure.message,'danger'); }
}
