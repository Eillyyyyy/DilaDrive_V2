import React, { useState, useCallback, useMemo } from 'react';
import { useData, useStore, toast, ForceState } from '../../web-admin/src/store.js';
import { NavCtx, BottomNav, Skeleton, ErrorState, Empty } from './ui.jsx';
import { Login, Register, Registered } from './auth.jsx';
import * as C from './customer.jsx';
import * as D from './driver.jsx';
import { Notifications } from './shared.jsx';

const CUSTOMER_TABS = ['home', 'bookings', 'create', 'notifications', 'profile'];
const DRIVER_TABS = ['dhome', 'dtrips', 'dhistory', 'dprofile'];
export const SCREENS = {
  login: Login, register: Register, registered: Registered,
  home: C.Home, bookings: C.Bookings, create: C.CreateBooking, edit: C.CreateBooking, bookingDetail: C.BookingDetail, bookingDone: C.BookingDone, cancelDone: C.CancelDone,
  quotations: C.Quotations, quotation: C.QuotationDetail, documents: C.Documents, document: C.DocumentView,
  notifications: Notifications, profile: C.Profile, account: C.UpdateAccount,
  dhome: D.Home, dtrips: D.Trips, dtrip: D.TripDetail, proof: D.Proof, dcomplete: D.Complete, dhistory: D.History, dprofile: D.Profile, daccount: D.UpdateAccount, dlicence: D.Licence, dvehicle: D.LinkedVehicle,
};
const fresh = (role) => (role === 'DRIVER' ? 'dhome' : role === 'CUSTOMER' ? 'home' : 'login');

/** One mobile app for Customer and Driver. `start` may be a screen name or {name, props}; `session` pre-signs-in for gallery previews. */
export function MobileApp({ session: initial = null, start, screenState, backTo, interactive = true }) {
  const { preview } = useStore(), data = useData();
  const startEntry = start ? (typeof start === 'string' ? { name: start } : start) : { name: fresh(initial?.role) };
  const [session, setSession] = useState(initial);
  const [stack, setStack] = useState([...(backTo ? [{ name: backTo }] : []), { ...startEntry, props: { ...(startEntry.props || {}), ...(screenState ? { force: screenState } : {}) } }]);
  const go = useCallback((fn) => interactive && setStack(fn), [interactive]);
  const nav = useMemo(() => ({
    root: stack[0].name, canBack: stack.length > 1, current: stack.at(-1),
    push: (name, props) => go((s) => [...s, { name, props }]), pop: () => go((s) => (s.length > 1 ? s.slice(0, -1) : s)),
    replace: (name, props) => go((s) => [...s.slice(0, -1), { name, props }]), tab: (name) => go(() => [{ name }]), reset: (name, props) => go(() => [{ name, props }]),
    signOut: () => { if (!interactive) return; setSession(null); setStack([{ name: 'login' }]); toast('Signed out.'); },
  }), [stack, go, interactive]);
  const top = stack.at(-1), Screen = SCREENS[top.name] || (() => <Empty title="Screen not found" />);
  const me = session && (session.role === 'CUSTOMER' ? data.customers : data.drivers).find((x) => x.id === session.id);
  const notes = session ? data.notifications.filter((n) => n.to.role === session.role && n.to.id === session.id && !n.readBy.includes(session.id)).length : 0;
  const guest = ['login', 'register', 'registered'].includes(top.name);
  const showNav = session && !guest && stack.length === 1 && [...CUSTOMER_TABS.filter((t) => t !== 'create'), ...DRIVER_TABS].includes(top.name);
  const login = (s) => { setSession(s); setStack([{ name: fresh(s.role) }]); };
  const force = top.props?.force || (preview !== 'normal' && !guest ? preview : null);
  const pinned = top.props?.force || null;
  return (
    <NavCtx.Provider value={nav}><ForceState.Provider value={pinned}>
      <div className="m-app" data-screen={top.name}>
        {top.name === 'login' ? <Login onLogin={login} {...top.props} /> : guest ? <Screen {...top.props} /> : !session || !me ? <Login onLogin={login} /> :
          force === 'loading' ? <Skeleton /> : force === 'error' ? <ErrorState onRetry={() => { import('../../web-admin/src/store.js').then((m) => m.setPreview('normal')); }} /> :
          <Screen me={me} session={session} {...top.props} />}
        {showNav && <BottomNav role={session.role} unread={notes} />}
        <Toasts />
      </div>
    </ForceState.Provider></NavCtx.Provider>
  );
}
function Toasts() { const { toasts } = useStore(); return <>{toasts.slice(-1).map((t) => <div key={t.id} className={`m-toast ${t.tone === 'danger' ? 'danger' : ''}`} role="status">{t.message}</div>)}</>; }
