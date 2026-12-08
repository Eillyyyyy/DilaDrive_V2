import React, { useState } from 'react';
import { useData, useStore, act } from '../store.js';
import { go } from '../router.js';
import * as R from '../services/queries.js';
import { REASSIGN_WINDOW_MIN, MILESTONE_LABELS } from '../domain/constants.js';
import { Page, Card, Table, Tabs, Button, Link, Badge, BookingBadge, AssignmentBadge, Facts, Timeline, DocPreview, Notice, Modal, Field, NotFound, Empty, MapPreview, useForm } from '../ui/components.jsx';
import { dateTime, customerName, route, duration, luggageText } from '../ui/format.js';
import { PairCard } from './bookings.jsx';

const booking = (s, id) => s.bookings.find((b) => b.id === id);
const driver = (s, id) => s.drivers.find((d) => d.id === id);
const vehicle = (s, id) => s.vehicles.find((v) => v.id === id);
const cust = (s, b) => customerName(s.customers.find((c) => c.id === b.customerId));

const GROUPS = [['CONFIRMED', 'Confirmed', ['CONFIRMED']], ['HELD', 'Held', ['HELD']], ['HISTORY', 'History', ['COMPLETED', 'REASSIGNED', 'RELEASED']]];
export function Assignments() {
  const s = useData();
  const [tab, setTab] = useState('CONFIRMED');
  const inTab = (t) => s.assignments.filter((a) => GROUPS.find(([k]) => k === t)[2].includes(a.status));
  const rows = inTab(tab).map((a) => ({ ...a, b: booking(s, a.bookingId) })).sort((x, y) => (tab === 'HISTORY' ? y.endedAt - x.endedAt : x.b.pickupAt - y.b.pickupAt));
  return (
    <Page title="Assignments">
      <Tabs value={tab} onChange={setTab} tabs={GROUPS.map(([k, l]) => [k, l, inTab(k).length])} />
      <Card flush><Table rows={rows} onRow={(a) => go(a.status === 'HELD' ? `verify-${a.bookingId}` : `assignment-${a.bookingId}`)} empty={{ title: 'No records in this tab' }} cols={[
        { h: 'Booking', r: (a) => <><Link to={a.status === 'HELD' ? `verify-${a.bookingId}` : `assignment-${a.bookingId}`}>{a.b.ref}</Link><small>{cust(s, a.b)}</small></> }, { h: 'Pickup', r: (a) => dateTime(a.b.pickupAt) }, { h: 'Driver', r: (a) => driver(s, a.driverId)?.name || a.driverName || "—" }, { h: 'Vehicle', r: (a) => vehicle(s, a.vehicleId)?.plate || a.plate || "—" },
        tab === 'CONFIRMED' && { h: 'Reassignment', r: (a) => { const w = R.reassignWindow(s, a.b); return w.allowed ? <Badge label={w.emergency ? 'Emergency only' : 'Allowed'} tone={w.emergency ? 'amber' : 'green'} /> : <Badge label="Closed" tone="grey" />; } },
        tab === 'HISTORY' && { h: 'Ended', r: (a) => dateTime(a.endedAt) },
        { h: 'Assignment', r: (a) => <AssignmentBadge a={a} /> }, { h: 'Booking status', r: (a) => <BookingBadge b={a.b} /> },
      ].filter(Boolean)} /></Card>
    </Page>
  );
}

function Reassign({ s, b, onClose }) {
  const w = R.reassignWindow(s, b), current = R.activeAssignment(s, b.id), { busy } = useStore();
  const f = useForm({ driverId: '', reason: '' });
  const { eligible, unavailable } = R.pairsFor(s, b, b.id);
  const options = eligible.filter((p) => p.driver.id !== current?.driverId);
  const save = async () => { if (f.apply(await act('reassignTrip', { bookingId: b.id, ...f.v }, 'Trip reassigned. Original Driver, new Driver and Customer notified.'))) onClose(); };
  return (
    <Modal wide title={`Reassign ${b.ref}`} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy || !w.allowed || !f.v.driverId || (w.emergency && !f.v.reason.trim())} onClick={save}>Confirm reassignment</Button></>}>
      {!w.allowed ? <Notice tone="red">{w.reason}</Notice> : w.emergency ? <Notice tone="amber"><strong>Emergency reassignment.</strong> Pickup is in {duration(w.minutes)}, inside the {REASSIGN_WINDOW_MIN}-minute window. A reason is required.</Notice> : <Notice>Pickup is in {duration(w.minutes)}. Normal reassignment is allowed.</Notice>}
      <Field label={w.emergency ? 'Emergency reason (required)' : 'Reason'} optional={!w.emergency} error={f.errors.reason}><textarea rows={2} value={f.v.reason} onChange={f.set('reason')} /></Field>
      <p className="hint">The category, stored fare and trip milestones stay as they are.</p>
      <h3>Eligible replacements ({R.categoryOf(s, b.category).name})</h3>
      {options.length ? options.map((p) => <PairCard key={p.driver.id} s={s} b={b} p={p} selected={f.v.driverId === p.driver.id} onSelect={f.set('driverId')} />) : <Empty title="No eligible replacement" text="The category cannot be changed during reassignment." />}
      {f.errors.driverId && <p className="err">{f.errors.driverId}</p>}
      {unavailable.filter((p) => p.driver.id !== current?.driverId).map((p) => <PairCard key={p.driver.id} s={s} b={b} p={p} />)}
    </Modal>
  );
}

export function AssignmentDetail({ id }) {
  const s = useData();
  const [open, setOpen] = useState(false);
  const b = booking(s, id), history = s.assignments.filter((x) => x.bookingId === id).reverse();
  if (!b || !history.length) return <NotFound what="Assignment" to="assignments" />;
  const a = R.latestAssignment(s, id) || history[0];
  const d = driver(s, a.driverId) || { name: a.driverName }, v = vehicle(s, a.vehicleId) || { plate: a.plate }, w = R.reassignWindow(s, b);
  const issues = a.status === 'CONFIRMED' ? R.pairIssues(s, d, b, b.id) : [];
  return (
    <Page title={`Assignment ${b.ref}`} crumbs={[['Assignments', 'assignments']]} badge={<AssignmentBadge a={a} />} actions={<><Button variant="ghost" onClick={() => go(`booking-${id}`)}>View booking</Button>{b.status === 'PENDING' ? <Button onClick={() => go(`verify-${id}`)}>Verify and assign</Button> : <Button disabled={!w.allowed} onClick={() => setOpen(true)}>Reassign trip</Button>}</>}>
      {['ASSIGNED', 'IN_PROGRESS'].includes(b.status) && !w.allowed && <Notice tone="amber">{w.reason}</Notice>}
      {issues.length > 0 && <Notice tone="amber"><strong>The assigned pair has a problem:</strong> {issues.join('. ')}.</Notice>}
      <div className="split">
        <Card title="Driver"><Facts cols={1} items={[['Name', <Link to={`driver-${d.id}`}>{d.name}</Link>], ['Phone', d.phone], ['Trip', `${route(b)}, ${dateTime(b.pickupAt)}`]]} /></Card>
        <Card title="Vehicle"><Facts cols={1} items={[['Registration', <Link to={`vehicle-${v.id}`}>{v.plate}</Link>], ['Model', `${v.brand} ${v.model}`], ['Capacity', `${v.pax} passengers, ${v.luggage} luggage units`]]} /></Card>
      </div>
      <Card title="Assignment history"><ul className="history">{history.map((x) => <li key={x.id}><span><strong>{driver(s, x.driverId)?.name || x.driverName || "—"}</strong> · {vehicle(s, x.vehicleId)?.plate || x.plate || "—"} <AssignmentBadge a={x} /></span>
        <small>Created {dateTime(x.createdAt)}{x.confirmedAt ? `. Confirmed ${dateTime(x.confirmedAt)} by ${s.admins.find((m) => m.id === x.confirmedBy)?.name}` : ''}{x.endedAt ? `. Ended ${dateTime(x.endedAt)}` : ''}</small>
        {x.reason && <small>{x.emergency ? 'Emergency reason: ' : 'Reason: '}{x.reason}</small>}</li>)}</ul></Card>
      {open && <Reassign s={s} b={b} onClose={() => setOpen(false)} />}
    </Page>
  );
}

const TRIP_TABS = [['ASSIGNED', 'Upcoming'], ['IN_PROGRESS', 'Active'], ['COMPLETED', 'Completed']];
export function Trips({ id }) {
  const s = useData();
  const tab = TRIP_TABS.some(([k]) => k === id) ? id : 'IN_PROGRESS';
  const rows = s.bookings.filter((b) => b.status === tab).sort((a, b) => (tab === 'COMPLETED' ? b.pickupAt - a.pickupAt : a.pickupAt - b.pickupAt));
  return (
    <Page title="Trips">
      <Tabs value={tab} onChange={(v) => go(`trips-${v}`)} tabs={TRIP_TABS.map(([k, l]) => [k, l, s.bookings.filter((b) => b.status === k).length])} />
      <Card flush><Table rows={rows} onRow={(b) => go(`trip-${b.id}`)} empty={{ title: `No ${TRIP_TABS.find(([k]) => k === tab)[1].toLowerCase()} trips` }} cols={[
        { h: 'Booking', r: (b) => <><Link to={`trip-${b.id}`}>{b.ref}</Link><small>{cust(s, b)}</small></> }, { h: 'Pickup', r: (b) => dateTime(b.pickupAt) }, { h: 'Route', r: route },
        { h: 'Driver', r: (b) => { const a = R.latestAssignment(s, b.id); return <>{driver(s, a.driverId).name}<small>{vehicle(s, a.vehicleId).plate}</small></>; } },
        { h: 'Current milestone', r: (b) => { const m = R.tripFor(s, b.id).milestones.at(-1); return <>{MILESTONE_LABELS[m.code]}<small>{dateTime(m.at)}</small></>; } },
        { h: 'Status', r: (b) => <BookingBadge b={b} /> },
      ]} /></Card>
      <p className="hint">Progress comes from Driver milestone updates. Live GPS tracking is out of scope.</p>
    </Page>
  );
}

export function TripDetail({ id }) {
  const s = useData();
  id = s.trips.find(t => t.id === id)?.bookingId || id;
  const b = booking(s, id), trip = b && R.tripFor(s, id);
  if (!trip) return <NotFound what="Trip" to="trips" />;
  const a = R.latestAssignment(s, id), d = driver(s, a?.driverId) || { name: trip.driverName }, v = vehicle(s, a?.vehicleId) || { plate: trip.vehicle?.registrationNumber }, inv = s.invoices.find((i) => i.bookingId === id);
  return (
    <Page title={`Trip ${b.ref}`} crumbs={[['Trips', `trips-${b.status}`]]} badge={<BookingBadge b={b} />} actions={<><Button variant="ghost" onClick={() => go(`booking-${id}`)}>View booking</Button><Button variant="ghost" onClick={() => go(`assignment-${id}`)}>Assignment</Button>{b.status === 'COMPLETED' && <Button onClick={() => go(inv ? `invoice-${inv.id}` : 'documents-charges')}>{inv ? 'View invoice' : 'Final charges'}</Button>}</>}>
      <div className="split wide-left">
        <Card title="Milestone timeline"><Timeline trip={trip} /><p className="hint">Only the assigned Driver can update milestones.</p></Card>
        <div>
          <Card title="Proof of service">{trip.proof ? <><DocPreview kind="Proof of service" file={trip.proof.fileName} /><p className="hint">Uploaded {dateTime(trip.proof.at)}</p></> : <p className="muted">Not uploaded yet. One image is required after Arrived at Destination, before completion.</p>}</Card>
          <Card title="Trip"><Facts cols={1} items={[['Customer', cust(s, b)], ['Driver', <Link to={`driver-${d.id}`}>{d.name}</Link>], ['Vehicle', <Link to={`vehicle-${v.id}`}>{v.plate}</Link>], ['Pickup', dateTime(b.pickupAt)], ['Passengers', b.pax], ['Luggage', luggageText(b.luggage)], ['Special requests', b.special]]} /></Card>
          <Card title="Route"><MapPreview b={b} /></Card>
        </div>
      </div>
    </Page>
  );
}
