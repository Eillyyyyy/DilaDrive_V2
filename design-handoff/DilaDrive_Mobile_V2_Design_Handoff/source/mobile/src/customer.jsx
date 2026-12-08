import React, { useState, useMemo } from 'react';
import { LuSearch, LuPlus, LuFileText, LuUser, LuBell, LuFolder, LuLogOut, LuMapPin, LuCircleCheck, LuTriangleAlert, LuDownload, LuCar, LuClock, LuPlane, LuClipboardList, LuReceipt, LuPhone, LuMail, LuBuilding2, LuPencil, LuX } from 'react-icons/lu';
import { useData, useStore, act, toast } from '../../web-admin/src/store.js';
import * as R from '../../web-admin/src/services/queries.js';
import { PLACES, placeById, estimateRoute, isAirportTransfer } from '../../web-admin/src/services/mock/places.js';
import { BOOKING_STATUS, MILESTONES, MILESTONE_LABELS, QUOTE_STATUS, COMPANY, DAY, MIN } from '../../web-admin/src/domain/constants.js';
import { time, date, dateTime, dayDate, money, route as routeText, luggageText, SLOTS, slotTime, fromDateInput, dateInput, customerName } from '../../web-admin/src/ui/format.js';
import { Btn, Badge, Status, Header, BellButton, Sheet, ConfirmSheet, Section, Banner, Empty, ChevronRow, Field, TextInput, Stepper, Route, Facts, useNav, LuCheck } from './ui.jsx';
import { openTarget } from './shared.jsx';

const hello = (now) => { const h = (new Date(now + 8 * 3600000)).getUTCHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const initials = (n) => n.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
const myBookings = (s, me) => s.bookings.filter((b) => b.customerId === me.id).sort((a, b) => b.pickupAt - a.pickupAt);
const unreadOf = (s, me) => s.notifications.filter((n) => n.to.role === 'CUSTOMER' && n.to.id === me.id && !n.readBy.includes(me.id)).length;
const label = (b) => BOOKING_STATUS[b.status];
const assignedDriver = (s, b) => { const a = R.latestAssignment(s, b.id); return a ? { driver: s.drivers.find((d) => d.id === a.driverId), vehicle: s.vehicles.find((v) => v.id === a.vehicleId) } : null; };
const CanBook = ({ me, children }) => me.verification === 'VERIFIED' && me.active ? children : null;
const VerifyBanner = ({ me }) => me.verification === 'PENDING' ? <Banner tone="amber">Your account is waiting for verification. You can create bookings after Fadilah Transportation verifies it.</Banner> : me.verification === 'REJECTED' ? <Banner tone="red">Your registration was rejected: {me.rejectionReason || 'No reason given.'} Contact Fadilah Transportation to update your details.</Banner> : null;

/* ---------------- Home ---------------- */
export function Home({ me }) {
  const s = useData(), nav = useNav(), all = myBookings(s, me), ok = me.verification === 'VERIFIED';
  const upcoming = all.filter((b) => ['ASSIGNED', 'IN_PROGRESS', 'PENDING'].includes(b.status)).sort((a, b) => a.pickupAt - b.pickupAt)[0];
  const needQuote = all.map((b) => R.quotesFor(s, b.id).find((q) => R.quoteState(s, q) === 'ISSUED' && b.status === 'PENDING')).filter(Boolean)[0];
  const drv = upcoming && assignedDriver(s, upcoming);
  return (<>
    <header className="m-header"><div className="m-grow"><div className="m-muted" style={{ fontSize: 14 }}>{hello(s.now)}</div><h1>{me.name}</h1></div><BellButton count={unreadOf(s, me)} /></header>
    <div className="m-scroll">
      <VerifyBanner me={me} />
      <div className="m-hero"><div style={{ fontSize: 20, fontWeight: 700 }}>Where would you like to go?</div>
        <button className="m-input" style={{ marginTop: 14, height: 52, borderRadius: 14, background: 'rgb(255 255 255 / .12)', border: 0, color: 'var(--m-on-primary-soft)', width: '100%' }} disabled={!ok} onClick={() => nav.tab('create')}><LuSearch aria-hidden /><span style={{ fontSize: 16 }}>Search pickup and drop-off</span></button>
        <Btn kind="light" icon={LuPlus} style={{ marginTop: 12, minHeight: 52, borderRadius: 14 }} disabled={!ok} onClick={() => nav.tab('create')}>Create booking</Btn>
        {!ok && <p style={{ marginTop: 10, fontSize: 13.5, color: 'var(--m-on-primary-soft)' }}>Booking opens once your account is verified.</p>}
      </div>
      {upcoming ? <button className="m-card" style={{ textAlign: 'left' }} onClick={() => nav.push('bookingDetail', { id: upcoming.id })}>
        <div className="m-between"><span className="m-muted m-strong" style={{ fontSize: 14 }}>Upcoming trip</span><Status label={label(upcoming)} /></div>
        <div style={{ margin: '6px 0 12px', fontSize: 22, fontWeight: 700, color: 'var(--m-primary)' }}>{dayDate(upcoming.pickupAt).split(',')[0] === dayDate(s.now).split(',')[0] && date(upcoming.pickupAt) === date(s.now) ? 'Today' : date(upcoming.pickupAt)}, {time(upcoming.pickupAt)}</div>
        <Route from={placeById(upcoming.pickupId).name} to={placeById(upcoming.dropoffId).name} />
        {drv && upcoming.status !== 'PENDING' ? <div className="m-between m-muted" style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--m-soft)', fontSize: 14 }}><span>{drv.driver.name.split(' ').slice(0, 2).join(' ')} · {drv.vehicle.plate}</span><span style={{ color: 'var(--m-accent)', fontWeight: 600 }}>Track progress</span></div> : <div className="m-muted" style={{ marginTop: 12, fontSize: 14 }}>Waiting for Fadilah Transportation to verify your booking.</div>}
      </button> : ok && <div className="m-card"><p className="m-strong">No upcoming trips</p><p className="m-muted m-small">Create a booking to schedule your next trip.</p></div>}
      {needQuote && <button className="m-card" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', background: 'var(--m-amber-wash)', borderColor: 'var(--m-amber-line)' }} onClick={() => nav.push('quotation', { id: needQuote.id })}>
        <span style={{ width: 44, height: 44, borderRadius: 99, background: 'var(--m-amber-bg)', color: 'var(--m-amber)', display: 'grid', placeItems: 'center', fontSize: 22 }}><LuFileText aria-hidden /></span>
        <span className="m-grow"><b style={{ display: 'block' }}>Quotation needs your response</b><span className="m-muted m-small">{needQuote.no} · {money(needQuote.total)}</span></span></button>}
      <Section title="Recent bookings" link={all.length ? 'See all' : null} onLink={() => nav.tab('bookings')} />
      {all.length ? <div className="m-card flush m-list">{all.slice(0, 3).map((b) => <BookingRow key={b.id} b={b} onClick={() => nav.push('bookingDetail', { id: b.id })} />)}</div> : <div className="m-card"><p className="m-muted">Your bookings will appear here.</p></div>}
    </div>
  </>);
}
const BookingRow = ({ b, onClick }) => <button className="m-item" onClick={onClick}><span className="m-grow"><span className="m-title" style={{ display: 'block' }}>{routeText(b)}</span><span className="m-muted m-small">{b.ref} · {date(b.pickupAt)}, {time(b.pickupAt)}</span></span><Status label={label(b)} /></button>;

/* ---------------- My Bookings ---------------- */
export function Bookings({ me, tab: t0 = 'upcoming' }) {
  const s = useData(), nav = useNav(), [tab, setTab] = useState(t0);
  const all = myBookings(s, me), up = all.filter((b) => ['PENDING', 'ASSIGNED', 'IN_PROGRESS'].includes(b.status)).sort((a, b) => a.pickupAt - b.pickupAt), past = all.filter((b) => !up.includes(b));
  const list = tab === 'upcoming' ? up : past;
  return (<>
    <Header title="My Bookings" back={false} />
    <div className="m-scroll">
      <div className="m-seg" role="group" aria-label="Booking list"><button aria-pressed={tab === 'upcoming'} onClick={() => setTab('upcoming')}>Upcoming ({up.length})</button><button aria-pressed={tab === 'past'} onClick={() => setTab('past')}>Past ({past.length})</button></div>
      {list.length === 0 ? <Empty icon={LuClipboardList} title={tab === 'upcoming' ? 'No upcoming bookings' : 'No past bookings'} text={tab === 'upcoming' ? 'Create a booking to schedule a trip.' : 'Completed, cancelled and rejected bookings appear here.'} action={tab === 'upcoming' && me.verification === 'VERIFIED' ? <Btn onClick={() => nav.tab('create')}>Create booking</Btn> : null} /> :
        list.map((b) => <button key={b.id} className="m-card" style={{ textAlign: 'left' }} onClick={() => nav.push('bookingDetail', { id: b.id })}><div className="m-between"><span className="m-strong m-time">{date(b.pickupAt)}, {time(b.pickupAt)}</span><Status label={label(b)} /></div><div style={{ margin: '10px 0 8px' }}><Route from={placeById(b.pickupId).name} to={placeById(b.dropoffId).name} /></div><div className="m-muted m-small">{b.ref} · {money(b.estimatedFare)} estimate</div></button>)}
    </div>
  </>);
}

/* ---------------- Booking detail ---------------- */
export function BookingDetail({ me, id, sheet: sh0 = null }) {
  const s = useData(), nav = useNav(), b = s.bookings.find((x) => x.id === id && x.customerId === me.id), [sheet, setSheet] = useState(sh0), [busy, setBusy] = useState(false);
  if (!b) return <><Header title="Booking" /><Empty title="Booking not found" text="It may belong to another account." action={<Btn onClick={() => nav.tab('bookings')}>My Bookings</Btn>} /></>;
  const trip = R.tripFor(s, b.id), drv = b.status !== 'PENDING' && b.status !== 'REJECTED' && b.status !== 'CANCELLED' ? assignedDriver(s, b) : (b.status === 'COMPLETED' ? assignedDriver(s, b) : null);
  const quotes = R.quotesFor(s, b.id).filter((q) => q.status !== 'DRAFT'), po = me.type === 'CORPORATE' ? R.poFor(s, b.id) : null, inv = s.invoices.find((i) => i.bookingId === b.id), rc = inv && R.receiptFor(s, inv.id);
  const pending = b.status === 'PENDING', done = trip?.milestones || [];
  const cancel = async () => { setBusy(true); const r = await act('cancelBooking', { id: b.id }, null, { role: 'CUSTOMER', id: me.id }); setBusy(false); setSheet(null); if (r.ok) nav.replace('cancelDone', { id: b.id }); };
  return (<>
    <Header title={b.ref} sub={`${date(b.pickupAt)}, ${time(b.pickupAt)}`} right={<Status label={label(b)} />} />
    <div className="m-scroll">
      {b.status === 'REJECTED' && <Banner tone="red"><b>Booking rejected.</b> {b.reason}</Banner>}
      {b.status === 'CANCELLED' && <Banner tone="amber">This booking was cancelled.</Banner>}
      {pending && <Banner tone="blue">Waiting for Fadilah Transportation to verify. You can change or cancel while it is Pending.</Banner>}
      <div className="m-card"><Route from={placeById(b.pickupId).name} to={placeById(b.dropoffId).name} />
        <div className="m-sep" style={{ margin: '14px 0' }} />
        <Facts items={[['Pickup', dateTime(b.pickupAt)], ['Vehicle category', R.categoryOf(s, b.category).name], ['Passengers', b.pax], ['Luggage', luggageText(b.luggage)], b.flight && ['Flight', `${b.flight.number || '—'} · ${b.flight.time || '—'}`], b.special && ['Special request', b.special, true]]} /></div>
      {drv && <div className="m-card"><Section title="Driver and vehicle" /><div style={{ marginTop: 8 }}><Facts items={[['Driver', drv.driver.name], ['Phone', drv.driver.phone], ['Vehicle', `${drv.vehicle.brand} ${drv.vehicle.model}`], ['Plate', drv.vehicle.plate]]} /></div></div>}
      {trip && <div className="m-card"><Section title="Trip progress" /><ol className="m-timeline" style={{ marginTop: 12 }}>{MILESTONES.map((m, i) => { const hit = done.find((x) => x.code === m); return <li key={m} className={hit ? 'done' : i === done.length ? 'now' : ''}><span className="d">{hit ? <LuCheck aria-hidden /> : i + 1}</span><span><b style={{ display: 'block', color: hit ? 'var(--m-text)' : undefined }}>{MILESTONE_LABELS[m]}</b>{hit && <span className="m-small">{time(hit.at)}</span>}</span></li>; })}</ol></div>}
      <div className="m-card"><Section title="Fare" /><table className="m-lines" style={{ marginTop: 6 }}><tbody><tr><td>Base fare ({b.distanceKm.toFixed(2)} km × RM {b.rate.toFixed(2)})</td><td>{money(b.estimatedFare)}</td></tr><tr className="total"><td>Estimated fare</td><td>{money(b.estimatedFare)}</td></tr></tbody></table><p className="m-hint" style={{ marginTop: 8 }}>Toll, parking and additional service time (RM 1.00 per minute) are added to the final invoice after the trip.</p></div>
      {(quotes.length > 0 || po || inv || b.quotationRequested) && <div className="m-card flush m-list">
        {b.quotationRequested && !quotes.length && <div className="m-item"><span className="m-grow m-muted">Quotation requested. Not issued yet.</span></div>}
        {quotes.map((q) => <button key={q.id} className="m-item" onClick={() => nav.push('quotation', { id: q.id })}><LuFileText aria-hidden /><span className="m-grow"><b style={{ display: 'block' }}>Quotation {q.no}</b><span className="m-muted m-small">{money(q.total)}</span></span><Badge tone={{ ISSUED: 'blue', APPROVED: 'green', REJECTED: 'red' }[R.quoteState(s, q)] || 'grey'}>{QUOTE_STATUS[R.quoteState(s, q)]}</Badge></button>)}
        {po && <button className="m-item" onClick={() => nav.push('document', { kind: 'po', id: po.id })}><LuClipboardList aria-hidden /><span className="m-grow"><b style={{ display: 'block' }}>Purchase Order {po.reference}</b><span className="m-muted m-small">Recorded by Fadilah Transportation</span></span></button>}
        {inv && <button className="m-item" onClick={() => nav.push('document', { kind: 'invoice', id: inv.id })}><LuReceipt aria-hidden /><span className="m-grow"><b style={{ display: 'block' }}>Invoice {inv.no}</b><span className="m-muted m-small">{money(inv.total)}</span></span><Badge tone="blue">Issued</Badge></button>}
        {rc && <button className="m-item" onClick={() => nav.push('document', { kind: 'receipt', id: rc.id })}><LuReceipt aria-hidden /><span className="m-grow"><b style={{ display: 'block' }}>Receipt {rc.no}</b><span className="m-muted m-small">{money(rc.amount)}</span></span><Badge tone="green">Paid</Badge></button>}
      </div>}
      <div className="m-card"><Section title="History" /><ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>{b.history.slice().reverse().slice(0, 6).map((h, i) => <li key={i} className="m-small" style={{ padding: '6px 0' }}><span className="m-muted">{dateTime(h.at)}</span><br />{h.event}</li>)}</ul></div>
      {pending && <><Btn kind="ghost" icon={LuPencil} onClick={() => nav.push('edit', { id: b.id })}>Edit booking</Btn><Btn kind="danger-ghost" icon={LuX} onClick={() => setSheet('cancel')}>Cancel booking</Btn></>}
    </div>
    {sheet === 'cancel' && <ConfirmSheet title="Cancel this booking?" label="Yes, cancel booking" danger busy={busy} onConfirm={cancel} onClose={() => setSheet(null)}><p className="m-muted">{b.ref} will be cancelled and the vehicle reserved for you will be released. This cannot be undone.</p></ConfirmSheet>}
  </>);
}
export function CancelDone({ id }) { const nav = useNav(), b = useData().bookings.find((x) => x.id === id); return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>Booking cancelled</h2><p className="m-muted">{b?.ref} was cancelled and the reservation released.</p><Btn onClick={() => nav.tab('bookings')}>Back to My Bookings</Btn></div>; }
export function BookingDone({ id, edited }) { const nav = useNav(), b = useData().bookings.find((x) => x.id === id); return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>{edited ? 'Booking updated' : 'Booking submitted'}</h2><p className="m-muted"><b>{b?.ref}</b> is <b>Pending</b>. Fadilah Transportation will verify it and assign your driver. You will be notified.</p><Btn onClick={() => nav.replace('bookingDetail', { id })}>View booking</Btn><Btn kind="ghost" onClick={() => nav.tab('home')}>Back to Home</Btn></div>; }

/* ---------------- Create / Edit booking ---------------- */
const MAP = { w: 340, h: 300, minLat: 2.1, maxLat: 4.7, minLon: 101.0, maxLon: 102.3 };
const proj = (p) => [((p.lon - MAP.minLon) / (MAP.maxLon - MAP.minLon)) * MAP.w, MAP.h - ((p.lat - MAP.minLat) / (MAP.maxLat - MAP.minLat)) * MAP.h];
function MockMap({ pickup, drop, onPin, focus }) {
  const near = PLACES.filter((p) => p.lat > 2.85 && p.lat < 3.5 && p.lon < 101.95);
  const zoom = { minLat: 2.85, maxLat: 3.5, minLon: 101.45, maxLon: 101.85 }, W = 340, H = 300;
  const P = (p) => [((p.lon - zoom.minLon) / (zoom.maxLon - zoom.minLon)) * W, H - ((p.lat - zoom.minLat) / (zoom.maxLat - zoom.minLat)) * H];
  const a = pickup && P(pickup), b = drop && P(drop);
  return <div className="m-map" role="group" aria-label="Map preview. Demonstration map, not a live map."><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pickup and drop-off pins">
    {[1, 2, 3, 4].map((i) => <line key={'h' + i} x1="0" x2={W} y1={i * 60} y2={i * 60} stroke="var(--m-map-grid)" />)}{[1, 2, 3, 4, 5].map((i) => <line key={'v' + i} y1="0" y2={H} x1={i * 57} x2={i * 57} stroke="var(--m-map-grid)" />)}
    <path d="M0 220 C80 190 120 240 200 200 S300 150 340 170" stroke="var(--m-map-poi)" strokeWidth="6" fill="none" opacity=".5" />
    {near.map((p) => { const [x, y] = P(p); const sel = p.id === pickup?.id || p.id === drop?.id; return <g key={p.id} className="m-pin" onClick={() => onPin?.(p)} role="button" aria-label={`Select ${p.name}`}><circle cx={x} cy={y} r={sel ? 0 : 6} fill="var(--m-map-poi)" /><circle cx={x} cy={y} r="16" fill="transparent" /></g>; })}
    {a && b && <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--m-accent)" strokeWidth="4" strokeDasharray="2 7" strokeLinecap="round" />}
    {a && <g><circle cx={a[0]} cy={a[1]} r="10" fill="var(--m-primary)" stroke="#fff" strokeWidth="3" /></g>}{b && <g><rect x={b[0] - 9} y={b[1] - 9} width="18" height="18" rx="5" fill="var(--m-accent)" stroke="#fff" strokeWidth="3" /></g>}
  </svg><span className="tag">Demonstration map</span></div>;
}
const STEPS = ['Route', 'Date and time', 'Passengers', 'Vehicle', 'Review'];
export function CreateBooking({ me, id, step: step0 = 0, preset, fail: fail0 = null, confirm: confirm0 = false, scenario }) {
  const s = useData(), nav = useNav(), { busy } = useStore(), editing = id ? s.bookings.find((b) => b.id === id && b.customerId === me.id) : null;
  const corp = me.type === 'CORPORATE', ok = me.verification === 'VERIFIED' && me.active;
  const [step, setStep] = useState(step0), [errs, setErrs] = useState(scenario === 'past' ? { minutes: 'Past time slots are not allowed.' } : {}), [fail, setFail] = useState(fail0), [q, setQ] = useState(''), [pick, setPick] = useState('pickup'), [confirm, setConfirm] = useState(confirm0);
  const day0 = R.dayStart(s.now);
  const [f, setF] = useState(() => editing ? { pickupId: editing.pickupId, dropoffId: editing.dropoffId, day: dateInput(editing.pickupAt), minutes: ((editing.pickupAt - R.dayStart(editing.pickupAt)) / MIN), pax: editing.pax, luggage: { ...editing.luggage }, flightNo: editing.flight?.number || '', flightTime: editing.flight?.time || '', special: editing.special || '', category: editing.category, quote: !!editing.quotationRequested, po: !!editing.poRequested, ...(preset || {}) } : { pickupId: '', dropoffId: '', day: '', minutes: null, pax: 1, luggage: { small: 0, medium: 0, large: 0 }, flightNo: '', flightTime: '', special: '', category: '', quote: false, po: false, ...(preset ? { ...preset, day: preset.dayOffset != null ? dateInput(day0 + preset.dayOffset * DAY) : preset.day } : {}) });
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); setFail(null); };
  const pAt = f.day && f.minutes != null ? slotTime(f.day, f.minutes) : 0;
  const [injectedFailure, setInjectedFailure] = useState(!fail0 && (scenario === 'update-failure' || scenario === 'conflict'));
  const [routeFailed, setRouteFailed] = useState(scenario === 'route');
  const routeInfo = !routeFailed && f.pickupId && f.dropoffId && f.pickupId !== f.dropoffId ? estimateRoute(f.pickupId, f.dropoffId) : { distanceKm: 0, durationMinutes: 0 };
  const airport = isAirportTransfer(f.pickupId, f.dropoffId);
  const req = { pickupAt: pAt, pax: f.pax, luggage: f.luggage, distanceKm: routeInfo.distanceKm, category: f.category };
  const opts = useMemo(() => (pAt && routeInfo.distanceKm ? R.categoryOptions(s, req, editing?.id) : []), [s, pAt, f.pax, f.luggage, routeInfo.distanceKm, editing]);
  const sel = opts.find((o) => o.id === f.category);
  const days = Array.from({ length: 14 }, (_, i) => day0 + i * DAY);
  const places = PLACES.filter((p) => !q || (p.name + p.area).toLowerCase().includes(q.toLowerCase()));
  const choose = (p) => { if (pick === 'pickup') { set('pickupId', p.id); setPick('drop'); } else set('dropoffId', p.id); setQ(''); };
  const check = (n) => { const e = {}; if (n === 0) { if (routeFailed) e.dropoffId = 'Retry route calculation.'; if (!f.pickupId) e.pickupId = 'Select a pickup location.'; if (!f.dropoffId) e.dropoffId = 'Select a drop-off location.'; else if (f.dropoffId === f.pickupId) e.dropoffId = 'Drop-off must differ from pickup.'; }
    if (n === 1) { if (!f.day) e.day = 'Select a date.'; else if (f.minutes == null) e.minutes = 'Select a pickup time.'; else if (pAt <= s.now) e.minutes = 'Past time slots are not allowed.'; }
    if (n === 2) { if (f.pax < 1) e.pax = 'Enter at least 1 passenger.'; }
    if (n === 3) { if (!f.category) e.category = 'Select a vehicle.'; else if (!sel?.available) e.category = 'This vehicle is not available for your trip.'; }
    setErrs(e); return !Object.keys(e).length; };
  const next = () => check(step) && setStep(step + 1);
  const payload = () => ({ id: editing?.id, pickupId: f.pickupId, dropoffId: f.dropoffId, pickupAt: pAt, pax: f.pax, luggage: f.luggage, special: f.special, flight: airport ? { number: f.flightNo, time: f.flightTime } : null, category: f.category, quotationRequested: f.quote, poRequested: corp && f.po });
  const submit = async () => {
    if (injectedFailure) {
      setInjectedFailure(false);
      setConfirm(false);
      setFail('The selected vehicle is no longer available. Choose another vehicle or pickup time.');
      setStep(3);
      return;
    }
    const r = await act(editing ? 'updateBooking' : 'submitBooking', payload(), null, { role: 'CUSTOMER', id: me.id });
    setConfirm(false);
    if (r.ok) { toast(editing ? 'Booking updated.' : 'Booking submitted.'); nav.reset('bookingDone', { id: r.result.id, edited: !!editing }); } else { setFail(r.error); setStep(r.fields?.pickupAt ? 1 : r.fields?.pax ? 2 : 3); }
  };
  const review = () => { if (!check(3)) return setStep(3); if (editing && (editing.category !== f.category || editing.estimatedFare !== sel.fare || editing.pickupAt !== pAt)) setConfirm(true); else submit(); };
  if (!ok) return <><Header title="Create booking" back={false} /><div className="m-scroll"><VerifyBanner me={me} />{me.verification === 'VERIFIED' && <Banner tone="red">This account is inactive.</Banner>}<Empty icon={LuClock} title="Booking is not available yet" text="Only verified accounts can create bookings." /></div></>;
  if (editing && editing.status !== 'PENDING') return <><Header title="Edit booking" /><Empty title="Cannot edit" text="Only Pending bookings can be changed." action={<Btn onClick={() => nav.pop()}>Back</Btn>} /></>;
  const pA = placeById(f.pickupId), pB = placeById(f.dropoffId);
  return (<>
    <Header title={editing ? 'Edit booking' : 'Create booking'} sub={`Step ${step + 1} of 5 · ${STEPS[step]}`} back={step > 0 || nav.canBack} />
    <div className="m-scroll" style={{ gap: 14 }}>
      <div className="m-steps" role="img" aria-label={`Step ${step + 1} of 5`}>{STEPS.map((_, i) => <i key={i} className={i <= step ? 'd' : ''} />)}</div>
      {scenario === "unconfigured" && <Banner tone="amber">Van 18 category pricing is unconfigured. Choose a configured category.</Banner>}
      {fail && <Banner tone="red" icon={LuTriangleAlert}><b>Could not save.</b> {fail}{editing && ' Your original booking has not been changed.'}</Banner>}
      {step === 0 && <>
        {routeFailed && <Banner tone="red">The route could not be calculated. <Btn kind="ghost" onClick={() => { setRouteFailed(false); setErrs({}); }}>Retry route</Btn></Banner>}
        <MockMap pickup={pA} drop={pB} onPin={choose} />
        <div className="m-seg" role="group" aria-label="Which location to set"><button aria-pressed={pick === 'pickup'} onClick={() => setPick('pickup')}>Pickup{pA ? ': ' + pA.name.split(' ')[0] : ''}</button><button aria-pressed={pick === 'drop'} onClick={() => setPick('drop')}>Drop-off{pB ? ': ' + pB.name.split(' ')[0] : ''}</button></div>
        <Field label={pick === 'pickup' ? 'Pickup location' : 'Drop-off location'} error={errs.pickupId || errs.dropoffId}><TextInput icon={LuSearch} value={q} onChange={setQ} placeholder="Search a place or tap a pin" aria-label="Search places" /></Field>
        <div className="m-card flush">{places.length ? places.slice(0, 6).map((p) => <button key={p.id} className="m-place" onClick={() => choose(p)}><LuMapPin aria-hidden style={{ color: 'var(--m-accent)', fontSize: 22 }} /><span className="m-grow"><b style={{ display: 'block', fontWeight: 600 }}>{p.name}</b><span className="m-muted m-small">{p.area}</span></span></button>) : <p className="m-muted" style={{ padding: 16 }}>No matching place. Try another name.</p>}</div>
        {routeInfo.distanceKm > 0 && <div className="m-card"><div className="m-between"><span className="m-muted">Road distance</span><b>{routeInfo.distanceKm.toFixed(2)} km</b></div><div className="m-between" style={{ marginTop: 6 }}><span className="m-muted">Estimated time</span><b>about {routeInfo.durationMinutes} min</b></div><p className="m-hint" style={{ marginTop: 8 }}>Demonstration estimate. The final route comes from the routing service.</p></div>}
      </>}
      {step === 1 && <>
        <Field label="Date" error={errs.day}><div className="m-chips">{days.map((d) => { const dt = new Date(d + 8 * 3600000); return <button key={d} className="m-daychip" aria-pressed={f.day === dateInput(d)} onClick={() => { set('day', dateInput(d)); set('minutes', null); }}><span style={{ fontSize: 12 }}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getUTCDay()]}</span><b style={{ fontSize: 20 }}>{dt.getUTCDate()}</b><span style={{ fontSize: 12 }}>{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][dt.getUTCMonth()]}</span></button>; })}</div></Field>
        <Field label="Pickup time" error={errs.minutes} hint="30-minute time slots">{!f.day ? <p className="m-muted">Select a date first.</p> : <div className="m-chips" style={{ flexWrap: 'wrap', overflow: 'visible' }}>{SLOTS.map((t) => { const past = slotTime(f.day, t.minutes) <= s.now; return <button key={t.minutes} className="m-chip" disabled={past} aria-pressed={f.minutes === t.minutes} onClick={() => set('minutes', t.minutes)}>{t.label}</button>; })}</div>}</Field>
      </>}
      {step === 2 && <>
        <div className="m-card"><div className="m-between"><b>Passengers</b><Stepper label="passengers" value={f.pax} min={1} max={15} onChange={(v) => set('pax', v)} /></div>{errs.pax && <p className="m-err">{errs.pax}</p>}</div>
        <div className="m-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}><b>Luggage</b>{[['small', 'Small bag'], ['medium', 'Medium suitcase'], ['large', 'Large suitcase']].map(([k, l]) => <div key={k} className="m-between"><span>{l}</span><Stepper label={l} value={f.luggage[k]} onChange={(v) => set('luggage', { ...f.luggage, [k]: v })} /></div>)}</div>
        {airport && <div className="m-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}><b><LuPlane aria-hidden style={{ verticalAlign: -3 }} /> Flight details</b><Field label="Flight number" optional><TextInput value={f.flightNo} onChange={(v) => set('flightNo', v)} placeholder="e.g. MH 000" /></Field><Field label="Flight time" optional><TextInput value={f.flightTime} onChange={(v) => set('flightTime', v)} placeholder="e.g. 14:30" /></Field></div>}
        <Field label="Special request" optional><textarea className="m-textarea" value={f.special} onChange={(e) => set('special', e.target.value)} placeholder="For example, child seat or meeting point" /></Field>
      </>}
      {step === 3 && <>
        {errs.category && <p className="m-err" role="alert">{errs.category}</p>}
        {opts.every((o) => !o.available) && <Banner tone="amber">No vehicle is available for this load and time. Go back to change the date, time or passengers.</Banner>}
        {opts.map((o) => <button key={o.id} className="m-vehicle" aria-pressed={f.category === o.id} disabled={!o.available} onClick={() => set('category', o.id)} style={!o.available ? { opacity: .55 } : undefined}>
          <span className="pic"><LuCar aria-hidden style={{ fontSize: 46 }} /></span><span className="m-grow"><b style={{ display: 'block' }}>{o.name} {o.recommended && <Badge tone="green">Recommended</Badge>}</b><span className="m-muted m-small">Up to {o.maxPax} passengers{!o.available && ` · ${o.reason}`}</span></span><b>{o.available ? money(o.fare) : '—'}</b></button>)}
        <p className="m-hint">Fare = road distance × category rate. Illustrative demonstration rates.</p>
      </>}
      {step === 4 && sel && <>
        <div className="m-card"><Route from={pA.name} to={pB.name} /><div className="m-sep" style={{ margin: '14px 0' }} /><Facts items={[['Pickup', dateTime(pAt)], ['Vehicle', sel.name], ['Passengers', f.pax], ['Luggage', luggageText(f.luggage)], airport && ['Flight', `${f.flightNo || '—'} · ${f.flightTime || '—'}`], f.special && ['Special request', f.special, true]]} /></div>
        <div className="m-card"><table className="m-lines"><tbody><tr><td>Base fare ({routeInfo.distanceKm.toFixed(2)} km × RM {sel.rate.toFixed(2)})</td><td>{money(sel.fare)}</td></tr><tr className="total"><td>Estimated fare</td><td>{money(sel.fare)}</td></tr></tbody></table><p className="m-hint" style={{ marginTop: 8 }}>No minimum fare. Toll and parking are charged as actually incurred. Additional service time is RM 1.00 per minute. Fadilah Transportation confirms the final charges after the trip.</p></div>
        <div className="m-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}><b>Optional documents</b>
          <label className="m-between" style={{ minHeight: 48 }}><span>Request a quotation</span><input type="checkbox" checked={f.quote} onChange={(e) => set('quote', e.target.checked)} style={{ width: 24, height: 24 }} /></label>
          {corp && <label className="m-between" style={{ minHeight: 48 }}><span>I will provide a Purchase Order</span><input type="checkbox" checked={f.po} onChange={(e) => set('po', e.target.checked)} style={{ width: 24, height: 24 }} /></label>}
          {(f.quote || f.po) && <p className="m-hint">Your booking will wait for {[f.quote && 'the approved quotation', f.po && 'the recorded Purchase Order'].filter(Boolean).join(' and ')} before it can be verified.</p>}</div>
        <p className="m-hint">Submitting reserves a driver and vehicle for you. Fadilah Transportation then verifies your booking.</p>
      </>}
      <div style={{ flex: 1 }} />
      {step < 4 ? <Btn onClick={step === 3 ? () => check(3) && setStep(4) : next}>Continue</Btn> : <Btn disabled={busy} onClick={review}>{busy ? <><span className="m-spin" />Submitting</> : editing ? 'Save changes' : 'Submit booking'}</Btn>}
      {step > 0 && <Btn kind="ghost" onClick={() => setStep(step - 1)}>Back</Btn>}
    </div>
    {confirm && sel && <ConfirmSheet title="Confirm changes" label="Save changes" busy={busy} onConfirm={submit} onClose={() => setConfirm(false)}>
      <p className="m-muted">Review the updated pickup and fare. Your original reservation is replaced when the update succeeds.</p>
      <div className="m-card"><div className="m-between"><span>Vehicle</span><b>{R.categoryOf(s, editing.category).name} → {sel.name}</b></div><div className="m-between" style={{ marginTop: 6 }}><span>Estimated fare</span><b>{money(editing.estimatedFare)} → {money(sel.fare)}</b></div></div>
      {R.quotesFor(s, editing.id).some((x) => ['ISSUED', 'APPROVED'].includes(x.status)) && <Banner tone="amber">Any issued quotation will be replaced and must be approved again.</Banner>}</ConfirmSheet>}
  </>);
}

/* ---------------- Quotations ---------------- */
export function Quotations({ me }) {
  const s = useData(), nav = useNav(), mine = s.quotations.filter((q) => q.status !== 'DRAFT' && s.bookings.find((b) => b.id === q.bookingId)?.customerId === me.id);
  return <><Header title="Quotations" />{mine.length ? <div className="m-scroll"><div className="m-card flush m-list">{mine.map((q) => <button key={q.id} className="m-item" onClick={() => nav.push('quotation', { id: q.id })}><span className="m-grow"><b style={{ display: 'block' }}>{q.no}</b><span className="m-muted m-small">{s.bookings.find((b) => b.id === q.bookingId).ref} · {money(q.total)}</span></span><Badge tone={{ ISSUED: 'blue', APPROVED: 'green', REJECTED: 'red' }[R.quoteState(s, q)] || 'grey'}>{QUOTE_STATUS[R.quoteState(s, q)]}</Badge></button>)}</div></div> : <Empty icon={LuFileText} title="No quotations" text="Quotations you request appear here." />}</>;
}
export function QuotationDetail({ me, id, sheet: sh0 = null }) {
  const s = useData(), nav = useNav(), q = s.quotations.find((x) => x.id === id), b = q && s.bookings.find((x) => x.id === q.bookingId && x.customerId === me.id), [sheet, setSheet] = useState(sh0), [reason, setReason] = useState(''), [rerr, setRerr] = useState('');
  const [done, setDone] = useState(null);
  if (!q || !b) return <><Header title="Quotation" /><Empty title="Quotation not found" action={<Btn onClick={() => nav.pop()}>Back</Btn>} /></>;
  const st = R.quoteState(s, q), can = st === 'ISSUED' && b.status === 'PENDING';
  const respond = async (approve) => { if (!approve && !reason.trim()) return setRerr('Give a short reason.'); const r = await act('respondQuotation', { id: q.id, approve, reason }, null, { role: 'CUSTOMER', id: me.id }); setSheet(null); if (r.ok) setDone(approve ? 'approved' : 'rejected'); };
  if (done) return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>Quotation {done}</h2><p className="m-muted">{q.no} was {done}. Fadilah Transportation has been notified.</p><Btn onClick={() => nav.replace('bookingDetail', { id: b.id })}>View booking</Btn></div>;
  return (<><Header title={q.no} right={<Badge tone={{ ISSUED: 'blue', APPROVED: 'green', REJECTED: 'red' }[st] || 'grey'}>{QUOTE_STATUS[st]}</Badge>} />
    <div className="m-scroll">
      {st === 'EXPIRED' && <Banner tone="amber">This quotation has expired. Contact Fadilah Transportation if you still need it.</Banner>}
      {st === 'SUPERSEDED' && <Banner tone="amber">Replaced because the booking changed.</Banner>}
      {st === 'REJECTED' && q.reason && <Banner tone="red">You rejected this quotation: {q.reason}</Banner>}
      <Paper title="Quotation" no={q.no} issuer={COMPANY} customer={customerName(me)} lines={q.lines} total={q.total} meta={[['Booking', b.ref], ['Route', routeText(b)], ['Pickup', dateTime(b.pickupAt)], ['Valid until', date(q.validUntil)]]} note={q.terms} />
      {can && <><Btn onClick={() => setSheet('approve')}>Approve quotation</Btn><Btn kind="danger-ghost" onClick={() => { setReason(''); setRerr(''); setSheet('reject'); }}>Reject quotation</Btn></>}
      <Btn kind="ghost" icon={LuDownload} onClick={() => toast('Simulated download. No file is created in this prototype.')}>Download PDF</Btn>
    </div>
    {sheet === 'approve' && <ConfirmSheet title="Approve this quotation?" label={`Approve ${money(q.total)}`} onConfirm={() => respond(true)} onClose={() => setSheet(null)}><p className="m-muted">Approving confirms the quoted amount of {money(q.total)} for {b.ref}.</p></ConfirmSheet>}
    {sheet === 'reject' && <Sheet title="Reject this quotation?" onClose={() => setSheet(null)}><Field label="Reason" error={rerr}><textarea className="m-textarea" value={reason} onChange={(e) => { setReason(e.target.value); setRerr(''); }} /></Field><Btn kind="danger" onClick={() => respond(false)}>Reject quotation</Btn><Btn kind="ghost" onClick={() => setSheet(null)}>Go back</Btn></Sheet>}
  </>);
}
function Paper({ title, no, issuer, customer, lines, total, meta, note, mark }) {
  return <div className="m-paper"><div className="m-between"><div><b style={{ fontSize: 18, color: 'var(--m-primary)' }}>{issuer.name}</b><div className="m-hint">{issuer.address}</div></div></div><div><div className="m-muted m-small">{title}</div><b style={{ fontSize: 20 }}>{no}</b></div>{mark && <span className="mark">{mark}</span>}
    <Facts items={[['Customer', customer, true], ...meta]} />{lines && <table className="m-lines"><tbody>{lines.map((l, i) => <tr key={i}><td>{l.label}</td><td>{money(l.amount)}</td></tr>)}<tr className="total"><td>Total</td><td>{money(total)}</td></tr></tbody></table>}{note && <p className="m-hint">{note}</p>}<p className="m-hint">Demonstration document with sample data.</p></div>;
}

/* ---------------- Business Documents ---------------- */
export function Documents({ me, tab: t0 = 'all' }) {
  const s = useData(), nav = useNav(), [tab, setTab] = useState(t0), mineB = s.bookings.filter((b) => b.customerId === me.id).map((b) => b.id);
  const docs = [
    ...(me.type === 'CORPORATE' ? s.purchaseOrders.filter((p) => p.customerId === me.id && mineB.includes(p.bookingId)).map((p) => ({ kind: 'po', id: p.id, no: p.reference, at: p.date, amount: p.amount, label: 'Purchase Order', ref: s.bookings.find((b) => b.id === p.bookingId).ref })) : []),
    ...s.quotations.filter((q) => mineB.includes(q.bookingId) && ['ISSUED', 'APPROVED', 'REJECTED', 'EXPIRED'].includes(q.status)).map((q) => ({ kind: 'quotation', id: q.id, no: q.no, at: q.issuedAt || q.createdAt, amount: q.total, label: 'Quotation', ref: s.bookings.find((b) => b.id === q.bookingId).ref })),
    ...s.invoices.filter((i) => mineB.includes(i.bookingId)).map((i) => ({ kind: 'invoice', id: i.id, no: i.no, at: i.issuedAt, amount: i.total, label: 'Invoice', ref: s.bookings.find((b) => b.id === i.bookingId).ref })),
    ...s.receipts.filter((r) => mineB.includes(r.bookingId)).map((r) => ({ kind: 'receipt', id: r.id, no: r.no, at: r.issuedAt, amount: r.amount, label: 'Receipt', ref: s.bookings.find((b) => b.id === r.bookingId).ref })),
  ].sort((a, b) => b.at - a.at).filter((d) => tab === 'all' || d.kind === tab);
  return (<><Header title="Business Documents" />
    <div className="m-scroll"><div className="m-chips">{[['all', 'All'], ['quotation', 'Quotations'], ...(me.type === 'CORPORATE' ? [['po', 'Purchase Orders']] : []), ['invoice', 'Invoices'], ['receipt', 'Receipts']].map(([k, l]) => <button key={k} className="m-chip" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
      {docs.length ? <div className="m-card flush m-list">{docs.map((d) => <button key={d.kind + d.id} className="m-item" onClick={() => nav.push(d.kind === 'quotation' ? 'quotation' : 'document', d.kind === 'quotation' ? { id: d.id } : { kind: d.kind, id: d.id })}><LuFileText aria-hidden style={{ fontSize: 24, color: 'var(--m-accent)' }} /><span className="m-grow"><b style={{ display: 'block' }}>{d.label} {d.no}</b><span className="m-muted m-small">{d.ref} · {date(d.at)}</span></span><b>{money(d.amount)}</b></button>)}</div> : <Empty icon={LuFolder} title="No documents" text="Business documents for your bookings appear here." />}</div></>);
}
export function DocumentView({ me, kind, id, preview: initialPreview = false }) {
  const s = useData(), nav = useNav();
  const [preview, setPreview] = useState(initialPreview);
  if (kind === 'po') {
    const po = s.purchaseOrders.find((p) => p.id === id && p.customerId === me.id);
    const booking = po && s.bookings.find((b) => b.id === po.bookingId && b.customerId === me.id);
    if (me.type !== 'CORPORATE' || !booking) return <><Header title="Document" /><Empty title="Document not found" /></>;
    return <><Header title={preview ? 'Purchase Order preview' : 'Purchase Order'} /><div className="m-scroll">
      {preview ? <Paper title="Purchase Order" no={po.reference} issuer={{ name: me.company.name, address: me.company.address }} customer="Fadilah Transportation" lines={[{ label: routeText(booking), amount: po.amount }]} total={po.amount} meta={[['Booking', booking.ref], ['Date', date(po.date)]]} mark="MOCK COPY" note={po.fileName} /> : <div className="m-card"><Facts items={[['Reference', po.reference], ['Booking', booking.ref], ['Date', date(po.date)], ['Amount', money(po.amount)], ['Document', po.fileName]]} /></div>}
      <Btn kind="ghost" onClick={() => setPreview(!preview)}>{preview ? 'Back to details' : 'Preview document'}</Btn>
      <Btn kind="ghost" onClick={() => nav.push('bookingDetail', { id: booking.id })}>View booking</Btn>
    </div></>;
  }
  const inv = kind === 'invoice' ? s.invoices.find((i) => i.id === id) : kind === 'receipt' ? s.invoices.find((i) => i.id === s.receipts.find((r) => r.id === id)?.invoiceId) : null;
  const rc = kind === 'receipt' ? s.receipts.find((r) => r.id === id) : null, b = inv && s.bookings.find((x) => x.id === inv.bookingId && x.customerId === me.id);
  if (!inv || !b) return <><Header title="Document" /><Empty title="Document not found" action={<Btn onClick={() => nav.pop()}>Back</Btn>} /></>;
  return (<><Header title={rc ? rc.no : inv.no} right={rc ? <Badge tone="green">Paid</Badge> : <Badge tone="blue">Issued</Badge>} />
    <div className="m-scroll"><Paper title={rc ? 'Receipt' : 'Invoice'} no={rc ? rc.no : inv.no} issuer={inv.snapshot.company} customer={customerName(inv.snapshot.customer)} lines={rc ? [{ label: `Full payment for ${inv.no}`, amount: rc.amount }] : inv.lines} total={rc ? rc.amount : inv.total} meta={[['Booking', b.ref], ['Route', routeText(b)], ['Driver', inv.snapshot.driver], ['Vehicle', inv.snapshot.plate], [rc ? 'Issued' : 'Invoice date', date(rc ? rc.issuedAt : inv.issuedAt)]]} mark={rc ? 'PAID' : null} note={rc ? 'Payment was received outside DilaDrive and confirmed by Fadilah Transportation.' : 'Pay Fadilah Transportation directly. DilaDrive does not take payments.'} />
      <Btn kind="ghost" icon={LuDownload} onClick={() => toast('Simulated download. No file is created in this prototype.')}>Download PDF</Btn>
      <Btn kind="ghost" onClick={() => nav.push('bookingDetail', { id: b.id })}>View booking</Btn></div></>);
}

/* ---------------- Profile / Update Account ---------------- */
export function Profile({ me, out: o0 = false }) {
  const s = useData(), nav = useNav(), [out, setOut] = useState(o0), corp = me.type === 'CORPORATE';
  return (<><Header title="Profile" back={false} />
    <div className="m-scroll">
      <div className="m-hero" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 6, padding: '24px 20px' }}>
        <div className="m-avatar" aria-hidden>{initials(customerName(me))}</div><div style={{ marginTop: 8, fontSize: 24, fontWeight: 700 }}>{customerName(me)}</div><div style={{ color: 'var(--m-on-primary-soft)' }}>{me.email}</div>
        <div style={{ marginTop: 10, display: 'flex', gap: 8 }}><span className="m-badge" style={{ background: 'rgb(255 255 255 / .14)' }}>{corp ? 'Corporate' : 'Individual'}</span><Status label={{ VERIFIED: 'Verified', PENDING: 'Pending', REJECTED: 'Rejected' }[me.verification]} /></div></div>
      <VerifyBanner me={me} />
      <ChevronRow icon={LuUser} label="Update Account" onClick={() => nav.push('account')} />
      <ChevronRow icon={LuFolder} label="Business Documents" onClick={() => nav.push('documents')} />
      <ChevronRow icon={LuFileText} label="Quotations" onClick={() => nav.push('quotations')} />
      <ChevronRow icon={LuLogOut} label="Sign Out" out onClick={() => setOut(true)} />
    </div>
    {out && <ConfirmSheet title="Sign out?" label="Sign Out" danger onConfirm={nav.signOut} onClose={() => setOut(false)}><p className="m-muted">You will need to sign in again to see your bookings.</p></ConfirmSheet>}
  </>);
}
export function UpdateAccount({ me, bad = false, ok: ok0 = false }) {
  const nav = useNav(), { busy } = useStore(), corp = me.type === 'CORPORATE', [v, setV] = useState({ name: bad ? '' : me.name, phone: bad ? '1234567890123456789012345678901' : me.phone, company: me.company }), [e, setE] = useState(bad ? { name: 'Enter the full name.', phone: 'Use at most 30 characters.' } : {}), [ok, setOk] = useState(ok0);
  const save = async () => { const r = await act('updateCustomerProfile', v, null, { role: 'CUSTOMER', id: me.id }); setE(r.fields || {}); if (r.ok) setOk(true); };
  if (ok) return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>Account updated</h2><p className="m-muted">Your details were saved.</p><Btn onClick={() => nav.pop()}>Back to Profile</Btn></div>;
  return (<><Header title="Update Account" /><div className="m-scroll">
    <Field label="Full name" error={e.name}><TextInput icon={LuUser} value={v.name} onChange={(x) => setV({ ...v, name: x })} /></Field>
    <Field label="Phone number" error={e.phone}><TextInput icon={LuPhone} value={v.phone} onChange={(x) => setV({ ...v, phone: x })} inputMode="tel" /></Field>
    <Field label="Email" hint="Email cannot be changed here."><div className="m-input disabled"><LuMail aria-hidden /><input aria-label="Email" value={me.email} disabled /></div></Field>
    {corp && [['name', 'Company name'], ['address', 'Company address'], ['contact', 'Contact person'], ['regNo', 'Company registration number']].map(([k, label]) => <Field key={k} label={label} optional={k === 'regNo'} error={e['company_' + k]}><TextInput value={v.company[k] || ''} onChange={(x) => setV({ ...v, company: { ...v.company, [k]: x } })} /></Field>)}
    <Btn disabled={busy} onClick={save}>Save changes</Btn><Btn kind="ghost" onClick={() => nav.pop()}>Cancel</Btn></div></>);
}
