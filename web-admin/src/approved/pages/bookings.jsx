import React, { useState } from 'react';
import { LuCheck, LuX, LuShieldCheck } from 'react-icons/lu';
import { useData, act } from '../store.js';
import { go } from '../router.js';
import * as R from '../services/queries.js';
import { BOOKING_STATUS } from '../domain/constants.js';
import { Page, Card, Table, Tabs, Search, Select, Button, Link, Badge, BookingBadge, VerifyBadge, QuoteBadge, AssignmentBadge, Facts, MapPreview, FareLines, Timeline, Notice, Confirm, NotFound, Empty } from '../ui/components.jsx';
import { dateTime, money, km, customerName, route, luggageText, dateInput } from '../ui/format.js';

const customer = (s, b) => s.customers.find((c) => c.id === b.customerId);
const driverName = (s, id) => s.drivers.find((d) => d.id === id)?.name;
const plate = (s, id) => s.vehicles.find((v) => v.id === id)?.plate;

export function Bookings({ id }) {
  const s = useData();
  const tab = BOOKING_STATUS[id] ? id : 'ALL';
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), [day, setDay] = useState('');
  const base = s.bookings.filter((b) => (!cat || b.category === cat) && (!day || dateInput(b.pickupAt) === day) && `${b.ref} ${b.legacyReference || ''} ${customerName(customer(s, b))} ${route(b)}`.toLowerCase().includes(q.toLowerCase()));
  const rows = base.filter((b) => tab === 'ALL' || b.status === tab).sort((a, b) => (tab === 'PENDING' ? a.pickupAt - b.pickupAt : b.pickupAt - a.pickupAt));
  const filtered = q || cat || day;
  return (
    <Page title="Bookings">
      <Tabs value={tab} onChange={(v) => go(v === 'ALL' ? 'bookings' : `bookings-${v}`)} tabs={[['ALL', 'All', base.length], ...Object.entries(BOOKING_STATUS).map(([k, l]) => [k, l, base.filter((b) => b.status === k).length])]} />
      <Card flush>
        <div className="filters"><Search value={q} onChange={setQ} placeholder="Search reference, customer or place" />
          <Select label="Vehicle category" value={cat} onChange={setCat} options={[['', 'All categories'], ...s.pricing.categories.map((c) => [c.id, c.name])]} />
          <input type="date" aria-label="Pickup date" value={day} onChange={(e) => setDay(e.target.value)} />
          {filtered && <Button variant="ghost" small onClick={() => { setQ(''); setCat(''); setDay(''); }}>Clear filters</Button>}
        </div>
        <Table rows={rows} onRow={(b) => go(`booking-${b.id}`)} empty={{ title: filtered ? 'No bookings match these filters' : 'No bookings in this status' }} cols={[
          { h: 'Booking', r: (b) => <><Link to={`booking-${b.id}`}>{b.ref}</Link><small>{customerName(customer(s, b))}</small></> },
          { h: 'Route', r: (b) => <>{route(b)}<small>{km(b.distanceKm)}</small></> },
          { h: 'Pickup', r: (b) => dateTime(b.pickupAt) },
          { h: 'Category', r: (b) => R.categoryOf(s, b.category).name },
          { h: 'Estimate', num: true, r: (b) => money(b.estimatedFare) },
          { h: 'Next step', r: (b) => <NextStep s={s} b={b} /> },
          { h: 'Status', r: (b) => <BookingBadge b={b} /> },
        ]} />
      </Card>
    </Page>
  );
}
function NextStep({ s, b }) {
  if (b.status !== 'PENDING') return <span className="muted">—</span>;
  if (R.isOverdue(s, b)) return <span className="warn-text">Pickup time passed</span>;
  const f = R.readiness(s, b).find((r) => !r.ok);
  if (f) return <span className="warn-text">{{ quote: 'Quotation approval needed', po: 'PO needed', customer: 'Customer inactive' }[f.key] || f.label}</span>;
  const h = R.heldAssignment(s, b.id);
  if (!h || R.pairIssues(s, s.drivers.find((d) => d.id === h.driverId), b, b.id).length) return <span className="warn-text">Choose another pair</span>;
  return <span className="ok-text">Ready to assign</span>;
}

function Reservation({ s, b }) {
  const a = [...s.assignments].reverse().find((x) => x.bookingId === b.id && ['HELD', 'RELEASED'].includes(x.status));
  if (!a) return <p className="muted">No temporary reservation.</p>;
  return <Facts cols={1} items={[['Status', <AssignmentBadge a={a} />], ['Reserved pair', `${driverName(s, a.driverId)} · ${plate(s, a.vehicleId)}`], ['Created', dateTime(a.createdAt)], a.status === 'RELEASED' && ['Released', `${dateTime(a.endedAt)}. ${a.reason}`], a.status === 'HELD' && ['Ends when', 'Approved, rejected, cancelled or updated']]} />;
}

function Requirements({ s, b }) {
  const q = R.openQuote(s, b.id) || R.quotesFor(s, b.id).at(-1), po = R.poFor(s, b.id), pending = b.status === 'PENDING';
  const corp = customer(s, b).type === 'CORPORATE';
  return (
    <div className="reqs">
      <div><strong>Quotation</strong><span>{b.quotationRequested ? 'Requested by Customer' : 'Not requested (optional)'}</span>
        {q ? <span><Link to={`quotation-${q.id}`}>{q.no}</Link> <QuoteBadge s={s} q={q} /></span> : null}
        {R.canCreateQuote(s, b) && <Button variant="ghost" small onClick={() => go(`quoteform-${b.id}`)}>Create quotation</Button>}
      </div>
      <div><strong>Purchase Order</strong><span>{!corp ? 'Not applicable (Individual)' : b.poRequested ? 'PO processing requested' : 'Not requested (optional)'}</span>
        {po && <span><Link to={`po-${po.id}`}>{po.reference}</Link></span>}
        {corp && !po && !['CANCELLED', 'REJECTED'].includes(b.status) && <Button variant="ghost" small onClick={() => go(`documents-po.${b.id}`)}>Record PO</Button>}
      </div>
    </div>
  );
}

function RejectDialog({ b, onClose }) {
  return <Confirm title={`Reject ${b.ref}?`} label="Reject booking" danger reason="Reason shown to the Customer" onClose={onClose} onConfirm={(reason) => act('rejectBooking', { id: b.id, reason }, 'Booking rejected. Reservation released.')}><p>The temporary reservation will be released and the Customer notified.</p></Confirm>;
}

export function BookingDetail({ id }) {
  const s = useData();
  const [reject, setReject] = useState(false);
  const b = s.bookings.find((x) => x.id === id);
  if (!b) return <NotFound what="Booking" to="bookings" />;
  const c = customer(s, b), a = R.latestAssignment(s, b.id), trip = R.tripFor(s, b.id), inv = s.invoices.find((i) => i.bookingId === b.id), rc = inv && R.receiptFor(s, inv.id);
  const pending = b.status === 'PENDING';
  return (
    <Page title={b.ref} crumbs={[['Bookings', 'bookings']]} badge={<BookingBadge b={b} />} actions={<>
      {pending && <Button variant="danger-outline" onClick={() => setReject(true)}>Reject booking</Button>}
      {pending && <Button icon={LuShieldCheck} onClick={() => go(`verify-${b.id}`)}>Verify and assign</Button>}
      {a && <Button variant="ghost" onClick={() => go(`trip-${b.id}`)}>View trip</Button>}
      {a?.status === 'CONFIRMED' && <Button variant="ghost" onClick={() => go(`assignment-${b.id}`)}>Assignment</Button>}
    </>}>
      {b.status === 'REJECTED' && <Notice tone="red"><strong>Rejection reason:</strong> {b.reason}</Notice>}
      {R.isOverdue(s, b) && <Notice tone="amber">{pending ? 'The pickup time has passed. This booking can no longer be confirmed.' : 'The pickup time has passed and the trip has not started.'}</Notice>}
      <div className="split wide-left">
        <div>
          <Card title="Trip details"><MapPreview b={b} /><Facts items={[['Pickup', dateTime(b.pickupAt)], ['Distance', km(b.distanceKm)], ['Passengers', b.pax], ['Estimated duration', `${b.durationMinutes} min`], ['Luggage', luggageText(b.luggage)], ['Selected category', R.categoryOf(s, b.category).name], ['Special requests', b.special], b.flight && ['Flight number', b.flight.number], b.flight && ['Flight time', b.flight.time]]} /></Card>
          <Card title="Fare breakdown">{inv ? <><FareLines lines={inv.lines} totalLabel="Final total" /><p className="row"><Link to={`invoice-${inv.id}`}>Open invoice {inv.no}</Link>{rc && <Link to={`receipt-${rc.id}`}>View receipt {rc.no}</Link>}</p></> : <><FareLines lines={[{ label: `Base fare: ${km(b.distanceKm)} × RM ${b.rate.toFixed(2)}`, amount: b.estimatedFare }]} totalLabel="Estimated fare" /><p className="hint">Toll, parking and additional service minutes are added when final charges are confirmed. The estimated fare is stored with this booking.</p></>}
            {b.status === 'COMPLETED' && !inv && <Button onClick={() => go('documents-charges')}>Confirm final charges</Button>}</Card>
          {trip && <Card title="Trip progress"><Timeline trip={trip} /></Card>}
        </div>
        <div>
          <Card title="Customer"><Facts cols={1} items={[['Name', <Link to={`customer-${c.id}`}>{customerName(c)}</Link>], c.company && ['Contact person', c.company.contact], ['Type', c.type === 'CORPORATE' ? 'Corporate' : 'Individual'], ['Phone', c.phone], ['Email', c.email], ['Verification', <VerifyBadge c={c} />]]} /></Card>
          <Card title="Quotation and PO requirements"><Requirements s={s} b={b} /></Card>
          {a && <Card title="Assigned Driver and Vehicle"><Facts cols={1} items={[['Driver', <Link to={`driver-${a.driverId}`}>{driverName(s, a.driverId)}</Link>], ['Vehicle', <Link to={`vehicle-${a.vehicleId}`}>{plate(s, a.vehicleId)}</Link>], ['Confirmed', dateTime(a.confirmedAt)]]} /></Card>}
          {!a && <Card title="Temporary reservation"><Reservation s={s} b={b} /></Card>}
          <Card title="Activity"><ul className="history">{[...b.history].reverse().map((h, i) => <li key={i}>{h.event}<small>{dateTime(h.at)}</small></li>)}</ul></Card>
        </div>
      </div>
      {reject && <RejectDialog b={b} onClose={() => setReject(false)} />}
    </Page>
  );
}

export function PairCard({ s, p, b, selected, onSelect, tag }) {
  const bad = p.issues.length > 0;
  const next = R.commitments(s, b.id).filter((c) => c.driverId === p.driver.id);
  return (
    <label className={`pair${selected ? ' selected' : ''}${bad ? ' blocked' : ''}`}>
      <input type="radio" name="pair" disabled={bad} checked={!!selected} onChange={() => onSelect(p.driver.id)} />
      <div>
        <strong>{p.driver.name}</strong>{tag && <Badge label={tag} tone="teal" />}
        {p.vehicle && <><span>{p.vehicle.brand} {p.vehicle.model} · {p.vehicle.plate} · {R.categoryOf(s, p.vehicle.category).name}</span>
          <span>Seats {p.vehicle.pax} (needs {b.pax}) · Luggage units {p.vehicle.luggage} (needs {R.luggageUnits(b.luggage)})</span></>}
        {bad ? <ul>{p.issues.map((i) => <li key={i}>{i}</li>)}</ul> : <span className="ok-text">Available for this period{next.length ? `. ${next.length} other commitment${next.length > 1 ? 's' : ''}, none overlapping.` : '.'}</span>}
      </div>
    </label>
  );
}

export function Verify({ id }) {
  const s = useData();
  const [chosen, setChosen] = useState(null);
  const [confirm, setConfirm] = useState(false), [reject, setReject] = useState(false);
  const b = s.bookings.find((x) => x.id === id);
  if (!b) return <NotFound what="Booking" to="bookings" />;
  if (b.status !== 'PENDING') return (
    <Page title="Verify and assign" crumbs={[['Bookings', 'bookings'], [b.ref, `booking-${b.id}`]]}>
      <Card><Empty title={`${b.ref} is ${BOOKING_STATUS[b.status]}`} text={R.activeAssignment(s, b.id) ? 'It already has one confirmed assignment. Use Reassign Trip to change it.' : 'Only Pending bookings can be verified.'} action={<Button onClick={() => go(`booking-${b.id}`)}>View booking</Button>} /></Card>
    </Page>
  );
  const held = R.heldAssignment(s, b.id);
  const { eligible, unavailable } = R.pairsFor(s, b, b.id);
  const heldVehicle = held && s.vehicles.find(v => v.id === held.vehicleId);
  const reservedDriver = held && s.drivers.find(d => d.id === held.driverId);
  const heldPair = heldVehicle && reservedDriver ? { driver: reservedDriver, vehicle: heldVehicle, issues: [] } : null;
  const heldDriver = held && s.drivers.find((d) => d.id === held.driverId);
  const heldIssues = held && !heldPair ? R.pairIssues(s, heldDriver, b, b.id) : [];
  const recommended = heldPair || eligible[0];
  const others = eligible.filter((p) => p.driver.id !== recommended?.driver.id);
  const selected = [heldPair, ...eligible].filter(Boolean).find(p => p.driver.id === chosen) || recommended;
  const checks = [...R.readiness(s, b), { key: 'pair', ok: !!selected, label: 'An eligible pair is selected' }];
  const ready = checks.every((x) => x.ok);
  const c = customer(s, b), cat = R.categoryOf(s, b.category);
  return (
    <Page title="Verify and assign" crumbs={[['Bookings', 'bookings'], [b.ref, `booking-${b.id}`]]} badge={<BookingBadge b={b} />}>
      {heldIssues.length > 0 && <Notice tone="amber"><strong>The reserved pair ({heldDriver?.name || "unavailable"}) is no longer eligible.</strong> {heldIssues.join('. ')}. Select another eligible pair.</Notice>}
      <div className="split wide-left">
        <div>
          <Card title="Booking to verify"><Facts items={[['Customer', customerName(c)], ['Route', route(b)], ['Pickup', dateTime(b.pickupAt)], ['Category chosen', cat.name], ['Passengers', b.pax], ['Luggage', luggageText(b.luggage)], ['Estimated fare', money(b.estimatedFare)], ['Special requests', b.special]]} /></Card>
          <Card title={heldPair ? 'Reserved pair (used by default)' : 'Suggested pair'}>
            {recommended ? <PairCard s={s} b={b} p={recommended} selected={selected === recommended} onSelect={setChosen} tag={heldPair ? 'Held' : null} /> : <Empty title="No eligible pair in this category" text="The category cannot be changed. Ask the Customer to change the date or time, or reject the booking." />}
          </Card>
          {others.length > 0 && <Card title={`Other eligible pairs (${others.length})`}>{others.map((p) => <PairCard key={p.driver.id} s={s} b={b} p={p} selected={selected === p} onSelect={setChosen} />)}</Card>}
          {unavailable.length > 0 && <Card title={`Unavailable ${cat.name} pairs (${unavailable.length})`}>{unavailable.map((p) => <PairCard key={p.driver.id} s={s} b={b} p={p} />)}</Card>}
        </div>
        <div className="sticky">
          <Card title="Confirmation summary">
            <ul className="checks">{checks.map((x) => <li key={x.key} className={x.ok ? 'ok' : 'no'}>{x.ok ? <LuCheck aria-label="Met" /> : <LuX aria-label="Not met" />}{x.label}</li>)}</ul>
            {selected && <Facts cols={1} items={[['Driver', selected.driver.name], ['Vehicle', `${selected.vehicle.plate} (${selected.vehicle.brand} ${selected.vehicle.model})`], ['Estimated fare', money(b.estimatedFare)]]} />}
            <Button className="block" disabled={!ready} onClick={() => setConfirm(true)}>Confirm booking and assign</Button>
            {!ready && <p className="hint">Resolve the unmet items to enable confirmation.</p>}
            <Button className="block" variant="danger-outline" onClick={() => setReject(true)}>Reject booking</Button>
          </Card>
          <Card title="Requirements"><Requirements s={s} b={b} /></Card>
          <Card title="Temporary reservation"><Reservation s={s} b={b} /></Card>
        </div>
      </div>
      {confirm && selected && <Confirm title={`Confirm ${b.ref}?`} label="Confirm and assign" onClose={() => setConfirm(false)}
        onConfirm={async () => { const r = await act('confirmBooking', { bookingId: b.id, driverId: selected.driver.id }, `${b.ref} assigned to ${selected.driver.name}.`); if (r.ok) go(`booking-${b.id}`); return r; }}>
        <p>This single step will:</p><ul className="bullets"><li>Verify the booking</li><li>Confirm {selected.driver.name} with {selected.vehicle.plate}</li>{held && selected.driver.id !== held.driverId && <li>Release the reserved pair</li>}<li>Set the booking to Assigned</li><li>Notify the Customer, Driver and Admins</li></ul>
      </Confirm>}
      {reject && <RejectDialog b={b} onClose={() => setReject(false)} />}
    </Page>
  );
}
