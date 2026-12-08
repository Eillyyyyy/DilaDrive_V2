import React from 'react';
import { createRoot } from 'react-dom/client';
import { SessionProvider } from '../auth/session.jsx';
import { StoreProvider, useStore } from './store.js';
import { useRoute } from './router.js';
import { Shell } from './shell.jsx';
import { Loading, ErrorState, NotFound } from './ui/components.jsx';
import { Dashboard, Calendar, Notifications, Admins, Preferences, Login } from './pages/overview.jsx';
import { Bookings, BookingDetail, Verify } from './pages/bookings.jsx';
import { Customers, CustomerDetail, Drivers, DriverDetail, DriverForm, Vehicles, VehicleDetail, VehicleForm } from './pages/accounts.jsx';
import { Assignments, AssignmentDetail, Trips, TripDetail } from './pages/operations.jsx';
import { Quotations, QuoteForm, QuotationDetail, Documents, InvoiceDetail, ReceiptDetail, PODetail, Pricing } from './pages/business.jsx';
import './styles.css';

const pages = { dashboard: Dashboard, calendar: Calendar, notifications: Notifications, admins: Admins, preferences: Preferences,
  bookings: Bookings, booking: BookingDetail, verify: Verify, customers: Customers, customer: CustomerDetail,
  drivers: Drivers, driver: DriverDetail, driverform: DriverForm, vehicles: Vehicles, vehicle: VehicleDetail, vehicleform: VehicleForm,
  assignments: Assignments, assignment: AssignmentDetail, trips: Trips, trip: TripDetail, quotations: Quotations,
  quoteform: QuoteForm, quotation: QuotationDetail, documents: Documents, invoice: InvoiceDetail, po: PODetail,
  receipt: ReceiptDetail, pricing: Pricing };
const keepFilters = ['bookings', 'customers', 'trips'];

function App() {
  const { profile, session, profileError, preview, toasts, retry } = useStore();
  const route = useRoute();
  const View = pages[route.name];
  return <>
    {!profile ? (session ? <main className="content">{profileError ? <ErrorState onRetry={retry} /> : <Loading />}</main> : <Login />) :
      <Shell>
        {preview === 'loading' ? <Loading /> : preview === 'error' ? <ErrorState onRetry={retry} /> :
          View ? <View key={keepFilters.includes(route.name) ? route.name : route.name + '-' + route.id} id={route.id} /> :
            <NotFound what="Page" to="dashboard" />}
      </Shell>}
    <div className="toasts" aria-live="polite">{toasts.map(t => <div key={t.id} className={'toast ' + t.tone}>{t.message}</div>)}</div>
  </>;
}

createRoot(document.getElementById('root')).render(<SessionProvider><StoreProvider><App /></StoreProvider></SessionProvider>);
