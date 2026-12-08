// Prototype-only controls. They stand in for the Customer and Driver apps until Phases 2 and 3.
import React, { useState } from 'react';
import { useStore, act, signIn, setPreview, advanceClock, resetDemo } from './store.js';
import { go } from './router.js';
import * as R from './services/queries.js';
import { MILESTONES, MILESTONE_LABELS, DAY, BOOKING_STATUS } from './domain/constants.js';
import { Modal, Tabs, Button, Field, Select, Notice, Badge, useForm } from './ui/components.jsx';
import { dateTime, money, km, customerName, dateInput, SLOTS, slotTime } from './ui/format.js';

export function DemoPanel({ onClose }) {
  const { data: s } = useStore();
  const [tab, setTab] = useState('session');
  return (
    <Modal drawer title="Demo controls" onClose={onClose}>
      <Notice tone="demo">For demonstration only. Not part of the product and not real authentication.</Notice>
      <Tabs value={tab} onChange={setTab} tabs={[['session', 'Session'], ['customer', 'Customer'], ['driver', 'Driver'], ['states', 'States'], ['guide', 'Scenarios']]} />
      {tab === 'session' && <Session s={s} />}
      {tab === 'customer' && <CustomerSim s={s} />}
      {tab === 'driver' && <DriverSim s={s} />}
      {tab === 'states' && <States />}
      {tab === 'guide' && <Guide onClose={onClose} />}
    </Modal>
  );
}
function Session({ s }) {
  const { adminId } = useStore();
  return (<>
    <h3>Signed-in role</h3>
    <div className="stack">{s.admins.filter((a) => a.active).map((a) => <label key={a.id} className="check"><input type="radio" name="role" checked={adminId === a.id} onChange={() => { signIn(a.id); go('dashboard'); }} />{a.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'}: {a.name}</label>)}</div>
    <p className="hint">The Customer and Driver app is a separate Flutter project with its own mock data. These tabs simulate their actions against this Admin's mock data.</p>
    <h3>Demo clock</h3><p><strong>{dateTime(s.now)}</strong> (Asia/Kuala_Lumpur)</p>
    <div className="row">{[[30, '+30 min'], [120, '+2 hours'], [1440, '+1 day']].map(([m, l]) => <Button key={m} variant="ghost" small onClick={() => advanceClock(m)}>{l}</Button>)}</div>
    <p className="hint">Use the clock to expire quotations or close reassignment windows.</p>
    <h3>Data</h3><Button variant="danger-outline" small onClick={() => { resetDemo(); go('dashboard'); }}>Reset demo data now</Button>
  </>);
}

function CustomerSim({ s }) {
  const [what, setWhat] = useState('book');
  return (<>
    <Select label="Customer action" value={what} onChange={setWhat} options={[['register', 'Register an account'], ['book', 'Submit a booking'], ['pending', 'Edit or cancel a Pending booking'], ['quote', 'Respond to a quotation']]} />
    {what === 'register' && <Register s={s} />}
    {what === 'book' && <Book s={s} />}
    {what === 'pending' && <Pending s={s} />}
    {what === 'quote' && <Respond s={s} />}
  </>);
}
function Register({ s }) {
  const blank = (type) => { const n = s.seq + 1; return { type, name: `Demo Customer ${n}`, email: `customer${n}@example.com`, phone: '012-000 9999', company: type === 'CORPORATE' ? { name: `Demo Company ${n} Sdn Bhd`, regNo: '', address: 'Demo address, Kuala Lumpur', contact: `Demo Customer ${n}` } : null }; };
  const f = useForm(blank('INDIVIDUAL'));
  const co = (k) => (e) => f.set('company')({ ...f.v.company, [k]: e.target.value });
  return (<>
    <Field label="Account type"><Select value={f.v.type} onChange={(t) => { Object.entries(blank(t)).forEach(([k, v]) => f.set(k)(v)); }} options={[['INDIVIDUAL', 'Individual'], ['CORPORATE', 'Corporate']]} /></Field>
    {[['name', 'Full name'], ['email', 'Email'], ['phone', 'Phone']].map(([k, l]) => <Field key={k} label={l} error={f.errors[k]}><input value={f.v[k]} onChange={f.set(k)} /></Field>)}
    {f.v.company && [['name', 'Company name'], ['regNo', 'Company registration number (optional)'], ['address', 'Company address'], ['contact', 'Contact person']].map(([k, l]) => <Field key={k} label={l} error={f.errors[`company_${k}`]}><input value={f.v.company[k]} onChange={co(k)} /></Field>)}
    <Button onClick={async () => { const r = await act('registerCustomer', f.v, 'Customer registered. See Admin notifications.', { role: 'GUEST' }); f.apply(r); if (r.ok) f.set('email')(`customer${s.seq + 2}@example.com`); }}>Submit registration</Button>
  </>);
}
function Book({ s }) {
  const f = useForm({ customerId: 'c1', pickupId: 'klsentral', dropoffId: 'klia1', day: dateInput(s.now + 2 * DAY), slot: 600, pax: 2, large: 1, medium: 0, small: 0, special: '', flight: '', category: '', quotationRequested: false, poRequested: false });
  const v = f.v, pickupAt = v.day ? slotTime(v.day, Number(v.slot)) : 0, airport = R.isAirportTransfer(v.pickupId, v.dropoffId);
  const req = { pickupId: v.pickupId, dropoffId: v.dropoffId, pickupAt, pax: Number(v.pax), luggage: { large: +v.large, medium: +v.medium, small: +v.small }, ...R.estimateRoute(v.pickupId, v.dropoffId) };
  const c = s.customers.find((x) => x.id === v.customerId), blocked = c.verification !== 'VERIFIED' || !c.active;
  const cats = pickupAt > s.now && req.pax >= 1 ? R.categoryOptions(s, req) : [];
  const category = cats.some((x) => x.id === v.category && x.available) ? v.category : '';
  const places = R.PLACES.map((p) => [p.id, p.name]);
  return (<>
    <Field label="Customer"><Select value={v.customerId} onChange={f.set('customerId')} options={s.customers.map((x) => [x.id, `${customerName(x)}${x.verification !== 'VERIFIED' ? ` (${x.verification.toLowerCase()})` : ''}`])} /></Field>
    {blocked ? <Notice tone="amber">Booking is locked. This account is {c.active ? c.verification.toLowerCase() : 'inactive'}.{c.rejectionReason && ` Reason: ${c.rejectionReason}`}</Notice> : <>
      <div className="form-grid">
        <Field label="Pickup" error={f.errors.pickupId}><Select value={v.pickupId} onChange={f.set('pickupId')} options={places} /></Field>
        <Field label="Drop-off" error={f.errors.dropoffId}><Select value={v.dropoffId} onChange={f.set('dropoffId')} options={places} /></Field>
        <Field label="Pickup date" error={f.errors.pickupAt}><input type="date" min={dateInput(s.now)} value={v.day} onChange={f.set('day')} /></Field>
        <Field label="Pickup time"><Select value={v.slot} onChange={f.set('slot')} options={SLOTS.map((t) => [t.minutes, t.label, v.day ? slotTime(v.day, t.minutes) <= s.now : false])} /></Field>
        <Field label="Passengers" error={f.errors.pax}><input type="number" min="1" value={v.pax} onChange={f.set('pax')} /></Field>
        {['large', 'medium', 'small'].map((k) => <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} luggage`}><input type="number" min="0" value={v[k]} onChange={f.set(k)} /></Field>)}
      </div>
      {airport && <Field label="Flight number" optional><input value={v.flight} onChange={f.set('flight')} /></Field>}
      <p>Mock route estimate: <strong>{km(req.distanceKm)}</strong></p>
      <h3>Vehicle category</h3>
      {cats.some((x) => x.available) ? <div className="stack">{cats.map((x) => <label key={x.id} className={`pair${category === x.id ? ' selected' : ''}${x.available ? '' : ' blocked'}`}><input type="radio" name="cat" disabled={!x.available} checked={category === x.id} onChange={() => f.set('category')(x.id)} /><div><strong>{x.name}</strong>{x.recommended && <Badge label="Recommended" tone="teal" />}<span>Up to {x.maxPax} passengers · {x.available ? money(x.fare) : x.reason}</span></div></label>)}</div> : <Notice tone="amber">No suitable vehicle is available. Change the date or time, or reduce the load.</Notice>}
      <label className="check"><input type="checkbox" checked={v.quotationRequested} onChange={f.set('quotationRequested')} />Request a quotation</label>
      {c.type === 'CORPORATE' && <label className="check"><input type="checkbox" checked={v.poRequested} onChange={f.set('poRequested')} />Request Purchase Order processing</label>}
      <Button disabled={!category} onClick={async () => { const r = await act('submitBooking', { ...req, category, special: v.special, flight: { number: v.flight }, quotationRequested: v.quotationRequested, poRequested: c.type === 'CORPORATE' && v.poRequested }, 'Booking submitted as Pending. Driver and Vehicle reserved.', { role: 'CUSTOMER', id: c.id }); f.apply(r); }}>Submit booking</Button>
    </>}
  </>);
}
function Pending({ s }) {
  const list = s.bookings.filter((b) => b.status === 'PENDING');
  const [id, setId] = useState('');
  const b = list.find((x) => x.id === id) || list[0];
  if (!b) return <p>No Pending bookings.</p>;
  const actor = { role: 'CUSTOMER', id: b.customerId };
  return (<>
    <Field label="Pending booking"><Select value={b.id} onChange={setId} options={list.map((x) => [x.id, `${x.ref} · ${customerName(s.customers.find((c) => c.id === x.customerId))}`])} /></Field>
    <p>Pickup: {dateTime(b.pickupAt)}</p>
    <div className="row"><Button variant="ghost" onClick={() => act('updateBooking', { id: b.id, pickupAt: b.pickupAt + DAY }, 'Booking moved one day later. Fare and reservation recalculated.', actor)}>Move pickup one day later</Button><Button variant="danger-outline" onClick={() => act('cancelBooking', { id: b.id }, 'Booking cancelled. Reservation released.', actor)}>Cancel booking</Button></div>
  </>);
}
function Respond({ s }) {
  const list = s.quotations.filter((q) => R.quoteState(s, q) === 'ISSUED');
  if (!list.length) return <p>No Issued quotation is waiting. Issue one from the Quotations page.</p>;
  return <div className="stack">{list.map((q) => { const b = s.bookings.find((x) => x.id === q.bookingId), actor = { role: 'CUSTOMER', id: b.customerId }; return (
    <div key={q.id} className="sim"><strong>{q.no} · {money(q.total)}</strong><span>{customerName(s.customers.find((c) => c.id === b.customerId))}, {b.ref}</span>
      <div className="row"><Button small onClick={() => act('respondQuotation', { id: q.id, approve: true }, 'Quotation approved.', actor)}>Approve</Button><Button small variant="danger-outline" onClick={() => act('respondQuotation', { id: q.id, approve: false, reason: 'Declined in demo.' }, 'Quotation rejected.', actor)}>Reject</Button></div></div>); })}</div>;
}

function DriverSim({ s }) {
  const list = s.bookings.filter((b) => ['ASSIGNED', 'IN_PROGRESS'].includes(b.status)).sort((a, b) => (a.status === b.status ? a.pickupAt - b.pickupAt : a.status === 'IN_PROGRESS' ? -1 : 1));
  const [id, setId] = useState('');
  const b = list.find((x) => x.id === id) || list[0];
  // Pin the selection so a re-ordered list does not switch trips.
  if (b && id !== b.id) setId(b.id);
  if (!b) return <p>No assigned trips.</p>;
  const a = R.activeAssignment(s, b.id), trip = R.tripFor(s, b.id), actor = { role: 'DRIVER', id: a.driverId };
  const next = MILESTONES[trip.milestones.length], needProof = next === 'COMPLETED' && !trip.proof;
  return (<>
    <Field label="Trip"><Select value={b.id} onChange={setId} options={list.map((x) => [x.id, `${x.ref} · ${s.drivers.find((d) => d.id === R.activeAssignment(s, x.id).driverId).name} · ${BOOKING_STATUS[x.status]}`])} /></Field>
    <p>Current: <strong>{MILESTONE_LABELS[trip.milestones.at(-1).code]}</strong></p>
    {next === 'COMPLETED' && <Button variant="ghost" disabled={!!trip.proof} onClick={() => act('uploadProof', { bookingId: b.id, fileName: `proof-sample-${b.ref}.jpg` }, 'Proof of service uploaded.', actor)}>{trip.proof ? 'Proof uploaded' : 'Upload sample proof of service'}</Button>}
    <Button disabled={needProof} onClick={() => act('advanceTrip', { bookingId: b.id, milestone: next }, `Milestone recorded: ${MILESTONE_LABELS[next]}.`, actor)}>{next === 'COMPLETED' ? 'Complete trip' : `Mark: ${MILESTONE_LABELS[next]}`}</Button>
    {needProof && <p className="hint">Upload proof of service before completing.</p>}
  </>);
}

function States() {
  const { preview } = useStore();
  return (<><h3>Preview a screen state</h3><div className="stack">{[['normal', 'Normal'], ['loading', 'Loading'], ['empty', 'Empty (records hidden, not deleted)'], ['error', 'Error with retry']].map(([k, l]) => <label key={k} className="check"><input type="radio" name="pv" checked={preview === k} onChange={() => setPreview(k)} />{l}</label>)}</div>
    <p className="hint">Validation, disabled, confirmation and success states appear in the forms and actions. For unauthorized access, sign in as Admin and open Admin Accounts.</p><Button variant="ghost" small onClick={() => go('admins')}>Open Admin Accounts</Button></>);
}
const SCENARIOS = [
  ['A. Customer verification', 'Register in the Customer tab, then approve in the verification queue.', 'customers-PENDING'],
  ['B. Standard booking', 'Submit a booking, then use Verify and assign.', 'bookings-PENDING'],
  ['C. Trip completion', 'Advance a trip in the Driver tab, upload proof, complete, then confirm charges, invoice and receipt.', 'trips-IN_PROGRESS'],
  ['D. Corporate booking', 'When requested: issue a quotation, approve it in the Customer tab, record the PO, then assign.', 'quotations'],
  ['E. Reassignment', 'Open an active assignment and reassign. Inside 120 minutes needs a reason.', 'assignments'],
  ['F. Cancellation', 'Cancel a Pending booking in the Customer tab and check the released reservation.', 'bookings-PENDING'],
  ['G. Booking rejection', 'Reject a Pending booking with a reason.', 'bookings-PENDING'],
  ['H. Quotation rejection', 'Reject a requested quotation and see confirmation stay locked.', 'quotations'],
];
const Guide = ({ onClose }) => <div className="stack">{SCENARIOS.map(([t, d, to]) => <div key={t} className="sim"><strong>{t}</strong><span>{d}</span><div><Button small variant="ghost" onClick={() => { go(to); onClose(); }}>Open starting page</Button></div></div>)}</div>;
