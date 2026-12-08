import React from 'react';
import { LuClipboardList, LuCalendarClock, LuHourglass, LuRoute, LuUserCheck, LuShieldAlert } from 'react-icons/lu';
import { Card, DataTable, ErrorState, Loading, StatusBadge, statusLabel } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { NotificationList } from './Notifications';
import { dateTime, malaysiaDate } from '../utils/format';

const columns = [
  { label: 'Booking', render: (item) => <><a className="link" href={'#bookings/' + item.id}>{item.reference}</a><small>{item.customer?.fullName}</small></> },
  { label: 'Route', render: (item) => <>{item.pickup?.address} → {item.dropoff?.address}</> },
  { label: 'Status', render: (item) => <StatusBadge value={item.status} /> },
];

function Metric({ title, hint, icon: Icon, resource, to }) {
  const value = resource?.loading ? '…' : resource?.data?.total ?? '—';
  return <a href={'#' + to} className="stat"><span className="ico"><Icon aria-hidden /></span><span><small>{title}</small><strong>{value}</strong><em>{resource?.error ? 'Unavailable' : hint}</em></span></a>;
}

function StatusOverview({ pending, active }) {
  const assigned = useResource('/bookings', { status: 'ASSIGNED', size: 1 });
  const completed = useResource('/bookings', { status: 'COMPLETED', size: 1 });
  const cancelled = useResource('/bookings', { status: 'CANCELLED', size: 1 });
  const rejected = useResource('/bookings', { status: 'REJECTED', size: 1 });
  const rows = [
    ['PENDING', pending], ['ASSIGNED', assigned], ['IN_PROGRESS', active],
    ['COMPLETED', completed], ['CANCELLED', cancelled], ['REJECTED', rejected],
  ];
  const max = Math.max(1, ...rows.map(([, result]) => result.data?.total ?? 0));
  return <ul className="bars">{rows.map(([status, result]) => {
    const count = result.data?.total;
    return <li key={status}><div className="status-bar">
      <span>{statusLabel(status)}</span><i aria-hidden><b className={'fill-' + status} style={{ width: (count ?? 0) / max * 100 + '%' }} /></i>
      <strong>{result.loading ? '…' : count ?? '—'}</strong>
    </div></li>;
  })}</ul>;
}

export function Dashboard({ notes, onRead, feedback }) {
  const today = malaysiaDate();
  const bookings = useResource('/bookings', { size: 5 });
  const todays = useResource('/bookings', { from: today, to: today, size: 1 });
  const pending = useResource('/bookings', { status: 'PENDING', size: 5 });
  const active = useResource('/bookings', { status: 'IN_PROGRESS', size: 1 });
  const scheduled = useResource('/bookings', { status: 'ASSIGNED', from: today, size: 5 });
  const verification = useResource('/accounts', { role: 'CUSTOMER', verificationStatus: 'PENDING', size: 1 });
  return <>
    <div className="stats">
      <Metric title="Total Bookings" hint="All statuses" icon={LuClipboardList} resource={bookings} to="bookings" />
      <Metric title="Today’s Bookings" hint="By pickup date (MYT)" icon={LuCalendarClock} resource={todays} to="calendar" />
      <Metric title="Pending Bookings" hint="Awaiting confirmation" icon={LuHourglass} resource={pending} to="bookings" />
      <Metric title="In-progress Bookings" hint="Current booking status" icon={LuRoute} resource={active} to="trips" />
      <Metric title="Available Drivers" hint="Availability unavailable" icon={LuUserCheck} to="drivers" />
      <Metric title="Pending Verifications" hint="Customer accounts" icon={LuShieldAlert} resource={verification} to="customers" />
    </div>
    <div className="split">
      <Card title="Needs attention" flush>
        {pending.loading ? <Loading /> : pending.error ? <ErrorState error={pending.error} retry={pending.reload} /> :
          <DataTable columns={columns} items={pending.data.items} empty="No pending bookings" />}
      </Card>
      <Card title="Booking status overview"><StatusOverview pending={pending} active={active} /></Card>
    </div>
    <div className="split">
      <Card title="Bookings by pickup" action={<a className="link" href="#bookings">View all</a>} flush>
        {bookings.loading ? <Loading /> : bookings.error ? <ErrorState error={bookings.error} retry={bookings.reload} /> :
          <DataTable columns={[...columns, { label: 'Pickup', render: (item) => dateTime(item.pickupAt) }]} items={bookings.data.items} empty="No bookings yet" />}
      </Card>
      <Card title="Recent notifications" action={<a className="link" href="#notifications">View all</a>} flush>
        <NotificationList resource={notes} onRead={onRead} feedback={feedback} />
      </Card>
    </div>
    <Card title="Assigned pickups from today (MYT)" flush>
      {scheduled.loading ? <Loading /> : scheduled.error ? <ErrorState error={scheduled.error} retry={scheduled.reload} /> :
        <DataTable columns={[...columns, { label: 'Pickup', render: (item) => dateTime(item.pickupAt) }]} items={scheduled.data.items} empty="No assigned pickups found" />}
    </Card>
  </>;
}
