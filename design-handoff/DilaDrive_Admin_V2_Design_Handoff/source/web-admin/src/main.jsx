import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LuX } from 'react-icons/lu';
import { useStore, setPreview, ForceState } from './store.js';
import { useRoute, RouteOverride } from './router.js';
import { Shell } from './shell.jsx';
import { DemoPanel } from './demo.jsx';
import { Loading, ErrorState, NotFound } from './ui/components.jsx';
import { Dashboard, Calendar, Notifications, Admins, Preferences, Login } from './pages/overview.jsx';
import { Bookings, BookingDetail, Verify } from './pages/bookings.jsx';
import { Customers, CustomerDetail, Drivers, DriverDetail, DriverForm, Vehicles, VehicleDetail, VehicleForm } from './pages/accounts.jsx';
import { Assignments, AssignmentDetail, Trips, TripDetail } from './pages/operations.jsx';
import { Quotations, QuoteForm, QuotationDetail, Documents, InvoiceDetail, ReceiptDetail, PODetail, Pricing } from './pages/business.jsx';

const PAGES = { dashboard: Dashboard, calendar: Calendar, notifications: Notifications, admins: Admins, preferences: Preferences, bookings: Bookings, booking: BookingDetail, verify: Verify,
  customers: Customers, customer: CustomerDetail, customeredit: (props) => <CustomerDetail {...props} edit /> , drivers: Drivers, driver: DriverDetail, driverform: DriverForm, vehicles: Vehicles, vehicle: VehicleDetail, vehicleform: VehicleForm,
  assignments: Assignments, assignment: AssignmentDetail, trips: Trips, trip: TripDetail, quotations: Quotations, quoteform: QuoteForm, quotation: QuotationDetail, documents: Documents, invoice: InvoiceDetail, po: PODetail, receipt: ReceiptDetail, pricing: Pricing };
const KEEP = ['bookings', 'customers', 'trips']; // list filters survive tab changes

export function AdminApp({ route: pinned, forceLogin, state }) {
  return <RouteOverride.Provider value={pinned ? (() => { const i = pinned.indexOf('-'); return { name: i < 0 ? pinned : pinned.slice(0, i), id: i < 0 ? '' : pinned.slice(i + 1) }; })() : null}><ForceState.Provider value={state || null}><App forceLogin={forceLogin} state={state} /></ForceState.Provider></RouteOverride.Provider>;
}
function App({ forceLogin, state }) {
  const { data, adminId, preview: live, toasts } = useStore(), preview = state || live;
  const route = useRoute();
  const [demo, setDemo] = useState(false);
  const signedIn = data.admins.some((a) => a.id === adminId && a.active);
  const View = PAGES[route.name];
  return (<>
    {!signedIn || forceLogin ? <Login /> : (
      <Shell onDemo={() => setDemo(true)}>
        {preview === 'loading' ? <Loading /> : preview === 'error' ? <ErrorState onRetry={() => setPreview('normal')} /> : View ? <View key={KEEP.includes(route.name) ? route.name : `${route.name}-${route.id}`} id={route.id} /> : <NotFound what="Page" to="dashboard" />}
      </Shell>
    )}
    {demo && signedIn && <DemoPanel onClose={() => setDemo(false)} />}
    <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.message}</div>)}</div>
  </>);
}
if (!globalThis.__DILADRIVE_HUB__ && document.getElementById('root')) createRoot(document.getElementById('root')).render(<App />);
