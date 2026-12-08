import React, { useState } from 'react';
import { Button, ErrorState, Loading, Select, statusLabel } from './ui';
import { ManagementList, useListing } from './Management';
import { useResource } from '../hooks/useResource';
import { dateTime, malaysiaDate } from '../utils/format';

export const bookingStatuses = ['PENDING','ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED','REJECTED'];
export const tripStatuses = ['ASSIGNED','ON_THE_WAY','ARRIVED_PICKUP','PICKED_UP','ARRIVED_DESTINATION','COMPLETED'];
const moneyFormat = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR' });
export const money = (value) => value == null ? 'Not available' : moneyFormat.format(value);
export const required = (value) => value ? 'Required' : 'Optional';
export const show = (value) => value == null || value === '' ? 'Not available' : value;
export function Resource({ resource, children }) {
  return resource.loading ? <Loading /> : resource.error ? <ErrorState error={resource.error} retry={resource.reload} /> : children(resource.data);
}
export function useOperationsList(path) {
  const listing = useListing();
  const [filters, setFilters] = useState({});
  const resource = useResource(path, { ...filters, reference: listing.query, page: listing.page, size: listing.size });
  const update = (key) => (e) => {
    setFilters((old) => ({ ...old, [key]: e.target.value }));
    listing.setPage(0);
  };
  const reset = () => { setFilters({}); listing.reset(); };
  return { listing, filters, update, reset, resource };
}
export function OperationalList({ title, model, columns, statuses, empty }) {
  const { listing, filters, update, reset, resource } = model;
  return <ManagementList title={title} listing={listing} resource={resource} columns={columns} empty={empty}
    searchLabel="Search booking reference" filters={<>
      <Select label="Status" options={[['','All statuses'], ...statuses.map((s) => [s,statusLabel(s)])]} value={filters.status || ''} onChange={update('status')} />
      <label className="field">Pickup from<input type="date" value={filters.from || ''} max={filters.to || undefined} onChange={update('from')} /></label>
      <label className="field">Pickup to<input type="date" value={filters.to || ''} min={filters.from || undefined} onChange={update('to')} /></label>
      <Button variant="ghost" onClick={reset}>Reset filters</Button>
    </>} />;
}
export function BookingTotals({ revision = 0 }) {
  const day = malaysiaDate();
  const total = useResource('/bookings', { size: 1 }, { revision });
  const today = useResource('/bookings', { from: day, to: day, size: 1 }, { revision });
  const pending = useResource('/bookings', { status: 'PENDING', size: 1 }, { revision });
  const assigned = useResource('/bookings', { status: 'ASSIGNED', size: 1 }, { revision });
  return <div className="stats operation-totals">{[
    ['Total Bookings', total], ["Today's Bookings (MYT)", today], ['Pending Bookings', pending], ['Assigned Bookings', assigned],
  ].map(([label, data]) => <div className="stat" key={label}><span><small>{label}</small><strong>{data.loading ? '…' : data.data?.total ?? '—'}</strong>
    {data.error && <button className="link" onClick={data.reload}>Retry total</button>}</span></div>)}</div>;
}
export function Appointment({ booking }) {
  return <><strong>{booking.reference}</strong><small>{booking.customer?.fullName}</small><small>{dateTime(booking.pickupAt)}</small></>;
}
