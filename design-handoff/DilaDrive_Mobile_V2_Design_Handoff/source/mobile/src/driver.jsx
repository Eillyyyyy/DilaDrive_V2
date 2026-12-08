import React, { useState, useEffect } from 'react';
import { LuUser, LuLogOut, LuCar, LuIdCard, LuCamera, LuImage, LuCircleCheck, LuTriangleAlert, LuRoute, LuPhone, LuHistory, LuMapPin, LuPlane } from 'react-icons/lu';
import { useData, useStore, act, toast } from '../../web-admin/src/store.js';
import * as R from '../../web-admin/src/services/queries.js';
import { placeById } from '../../web-admin/src/services/mock/places.js';
import { MILESTONES, MILESTONE_LABELS, BOOKING_STATUS, MIN } from '../../web-admin/src/domain/constants.js';
import { time, date, dateTime, luggageText, customerName, route as routeText, duration, dateInput, fromDateInput } from '../../web-admin/src/ui/format.js';
import { Btn, Badge, Status, Header, BellButton, ConfirmSheet, Section, Banner, Empty, ChevronRow, Field, TextInput, Route, Facts, useNav, LuCheck } from './ui.jsx';

const NEXT_LABEL = { ON_THE_WAY: 'Mark On The Way', ARRIVED_PICKUP: 'Mark Arrived at Pickup', PICKED_UP: 'Mark Passenger Picked Up', ARRIVED_DESTINATION: 'Mark Arrived at Destination', COMPLETED: 'Complete Trip' };
const unreadOf = (s, me) => s.notifications.filter((n) => n.to.role === 'DRIVER' && n.to.id === me.id && !n.readBy.includes(me.id)).length;
const trips = (s, me) => s.assignments.filter((a) => a.driverId === me.id && ['CONFIRMED', 'COMPLETED'].includes(a.status)).map((a) => ({ a, b: s.bookings.find((b) => b.id === a.bookingId), t: R.tripFor(s, a.bookingId) })).filter((x) => x.b);
const active = (s, me) => trips(s, me).filter((x) => ['ASSIGNED', 'IN_PROGRESS'].includes(x.b.status)).sort((p, q) => p.b.pickupAt - q.b.pickupAt);
const hello = (now) => { const h = (new Date(now + 8 * 3600000)).getUTCHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const Steps = ({ n }) => <div className="m-steps" role="img" aria-label={`Trip progress, step ${n} of 6`}>{MILESTONES.map((m, i) => <i key={m} className={i < n ? 'd' : ''} />)}</div>;
const InactiveBanner = ({ me }) => !me.active ? <Banner tone="red">This account is inactive. Contact Fadilah Transportation.</Banner> : null;

export function Home({ me, sheet: sh0 = false }) {
  const s = useData(), nav = useNav(), list = active(s, me), next = list[0];
  const nxt = next && MILESTONES[next.t.milestones.length];
  const sameDay = (x) => R.dayStart(x.b.pickupAt) === R.dayStart(s.now);
  const today = list.filter(sameDay);
  const [sheet, setSheet] = useState(sh0);
  const adv = async () => { setSheet(false); if (nxt === 'COMPLETED') return nav.push('dcomplete', { id: next.b.id }); await act('advanceTrip', { bookingId: next.b.id, milestone: nxt }, `${MILESTONE_LABELS[nxt]} recorded.`, { role: 'DRIVER', id: me.id }); };
  return (<>
    <header className="m-header"><div className="m-grow"><div className="m-muted" style={{ fontSize: 14 }}>{hello(s.now)}</div><h1>{me.name.split(' ').slice(0, 2).join(' ')}</h1></div><BellButton count={unreadOf(s, me)} /></header>
    <div className="m-scroll"><InactiveBanner me={me} />
      {next ? <div className="m-hero">
        <div className="m-between"><span style={{ fontSize: 14, fontWeight: 600, color: 'var(--m-on-primary-soft)' }}>Next pickup</span><Status label={BOOKING_STATUS[next.b.status]} /></div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6 }}><span style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.1 }}>{time(next.b.pickupAt)}</span><span style={{ color: 'var(--m-on-primary-soft)', fontSize: 15 }}>{R.dayStart(next.b.pickupAt) === R.dayStart(s.now) ? 'Today' : date(next.b.pickupAt)} · {next.b.pickupAt > s.now ? `in ${duration(Math.round((next.b.pickupAt - s.now) / MIN))}` : 'due now'}</span></div>
        <div style={{ marginTop: 14 }}><Route from={placeById(next.b.pickupId).name} to={placeById(next.b.dropoffId).name} /></div>
        <div style={{ margin: '16px 0 8px' }}><Steps n={next.t.milestones.length} /></div><div style={{ fontSize: 13, color: 'var(--m-on-primary-soft)' }}>Step {next.t.milestones.length} of 6 · {MILESTONE_LABELS[MILESTONES[next.t.milestones.length - 1]]}</div>
        <Btn kind="light" style={{ marginTop: 14 }} disabled={!me.active} onClick={() => setSheet(true)}>{NEXT_LABEL[nxt]}</Btn>
        <button className="m-link" style={{ color: '#fff', marginTop: 12, width: '100%', textAlign: 'center' }} onClick={() => nav.push('dtrip', { id: next.b.id })}>Trip details</button>
      </div> : <div className="m-card"><p className="m-strong">No trips assigned</p><p className="m-muted m-small">New assignments appear here and in your notifications.</p></div>}
      <div className="m-between"><span className="m-section"><h2>Today's trips</h2></span><span className="m-muted m-small">{today.length} trip{today.length === 1 ? '' : 's'}</span></div>
      {today.length ? <div className="m-card flush m-list">{today.map(({ b }) => <TripRow key={b.id} b={b} s={s} onClick={() => nav.push('dtrip', { id: b.id })} />)}</div> : <div className="m-card"><p className="m-muted">Nothing scheduled for today.</p></div>}
    </div>
    {sheet && <ConfirmSheet title={NEXT_LABEL[nxt]} label="Confirm" onConfirm={adv} onClose={() => setSheet(false)}><p className="m-muted">This records the time and tells the Customer and Fadilah Transportation. You cannot undo it.</p></ConfirmSheet>}
  </>);
}
const TripRow = ({ b, s, onClick }) => <button className="m-item" onClick={onClick}><span style={{ width: 56, fontWeight: 700, color: 'var(--m-primary)', fontSize: 17 }}>{time(b.pickupAt)}</span><span className="m-grow"><b style={{ display: 'block', fontWeight: 600 }}>{routeText(b)}</b><span className="m-muted m-small">{customerName(s.customers.find((c) => c.id === b.customerId))} · {b.pax} passenger{b.pax > 1 ? 's' : ''}</span></span><Status label={BOOKING_STATUS[b.status]} /></button>;

export function Trips({ me }) {
  const s = useData(), nav = useNav(), list = active(s, me);
  return (<><Header title="Trips" back={false} /><div className="m-scroll"><InactiveBanner me={me} />{list.length ? list.map(({ b }) => <button key={b.id} className="m-card" style={{ textAlign: 'left' }} onClick={() => nav.push('dtrip', { id: b.id })}><div className="m-between"><span className="m-time">{date(b.pickupAt)}, {time(b.pickupAt)}</span><Status label={BOOKING_STATUS[b.status]} /></div><div style={{ margin: '10px 0 6px' }}><Route from={placeById(b.pickupId).name} to={placeById(b.dropoffId).name} /></div><div className="m-muted m-small">{b.ref} · {b.pax} passengers</div></button>) : <Empty icon={LuRoute} title="No upcoming trips" text="Trips assigned to you appear here." />}</div></>);
}
export function TripDetail({ me, id, sheet: sh0 = false }) {
  const s = useData(), nav = useNav(), b = s.bookings.find((x) => x.id === id), a = b && R.latestAssignment(s, b.id), [sheet, setSheet] = useState(sh0);
  if (!b || !a || a.driverId !== me.id) return <><Header title="Trip" /><Empty title="Trip not available" text="It may have been reassigned to another driver." action={<Btn onClick={() => nav.tab('dtrips')}>Back to Trips</Btn>} /></>;
  const t = R.tripFor(s, b.id), c = s.customers.find((x) => x.id === b.customerId), v = s.vehicles.find((x) => x.id === a.vehicleId), live = ['ASSIGNED', 'IN_PROGRESS'].includes(b.status), nxt = live && MILESTONES[t.milestones.length];
  const go = async () => { setSheet(false); if (nxt === 'COMPLETED') return nav.push('dcomplete', { id: b.id }); await act('advanceTrip', { bookingId: b.id, milestone: nxt }, `${MILESTONE_LABELS[nxt]} recorded.`, { role: 'DRIVER', id: me.id }); };
  return (<><Header title={b.ref} sub={`${date(b.pickupAt)}, ${time(b.pickupAt)}`} right={<Status label={BOOKING_STATUS[b.status]} />} />
    <div className="m-scroll"><InactiveBanner me={me} />
      <div className="m-card"><Route from={placeById(b.pickupId).name} to={placeById(b.dropoffId).name} /><div className="m-sep" style={{ margin: '14px 0' }} /><Facts items={[['Customer', customerName(c)], ['Phone', c.phone], ['Passengers', b.pax], ['Luggage', luggageText(b.luggage)], b.flight && ['Flight', `${b.flight.number || '—'} · ${b.flight.time || '—'}`], ['Vehicle', v && `${v.plate}`], b.special && ['Special request', b.special, true]]} /></div>
      <div className="m-card"><Section title="Progress" /><ol className="m-timeline" style={{ marginTop: 12 }}>{MILESTONES.map((m, i) => { const hit = t.milestones.find((x) => x.code === m); return <li key={m} className={hit ? 'done' : i === t.milestones.length ? 'now' : ''}><span className="d">{hit ? <LuCheck aria-hidden /> : i + 1}</span><span><b style={{ display: 'block', color: hit ? 'var(--m-text)' : undefined }}>{MILESTONE_LABELS[m]}</b>{hit && <span className="m-small">{time(hit.at)}</span>}{m === 'COMPLETED' && t.proof && <span className="m-small"> · proof uploaded</span>}</span></li>; })}</ol></div>
      {t.proof && <div className="m-card"><Section title="Proof of service" /><p className="m-muted m-small" style={{ marginTop: 6 }}>{t.proof.fileName} · {dateTime(t.proof.at)}</p></div>}
      {live && nxt && <>{nxt === 'COMPLETED' && !t.proof && <Banner tone="blue">Upload proof of service before you complete this trip.</Banner>}<Btn disabled={!me.active} onClick={() => (nxt === 'COMPLETED' ? nav.push(t.proof ? 'dcomplete' : 'proof', { id: b.id }) : setSheet(true))}>{nxt === 'COMPLETED' ? (t.proof ? 'Complete Trip' : 'Upload Proof of Service') : NEXT_LABEL[nxt]}</Btn></>}
      {live && !nxt && <Btn disabled>Trip finished</Btn>}
      {nxt === 'ARRIVED_DESTINATION' + '' && null}
      {live && nxt === 'COMPLETED' && t.proof && null}
      {b.status === 'COMPLETED' && <Banner tone="green">Trip completed. Fadilah Transportation will confirm the final charges.</Banner>}
    </div>
    {sheet && <ConfirmSheet title={NEXT_LABEL[nxt]} label="Confirm" onConfirm={go} onClose={() => setSheet(false)}><p className="m-muted">This records the time and notifies the Customer. You cannot undo it.</p></ConfirmSheet>}
  </>);
}
export function Proof({ me, id, picked = null, status = 'idle', percent = 0, message = '' }) {
  const s = useData(), nav = useNav(), { preview } = useStore(), b = s.bookings.find((x) => x.id === id), t = b && R.tripFor(s, b.id);
  const [file, setFile] = useState(picked ? { name: `proof-${picked}-sample.jpg`, src: picked } : null), [pct, setPct] = useState(percent), [state, setState] = useState(status), [err, setErr] = useState(message);
  const ready = t && t.milestones.length === MILESTONES.indexOf('COMPLETED');
  const choose = (src) => { setFile({ name: `proof-${src}-${b.ref}.jpg`, src }); setState('idle'); setErr(''); };
  useEffect(() => { if (state !== 'up') return; const i = setInterval(() => setPct((p) => Math.min(100, p + 20)), 200); return () => clearInterval(i); }, [state]);
  useEffect(() => { if (state === 'up' && pct >= 100) { (async () => { if (preview === 'error') { setState('fail'); setErr('Upload failed. Check your connection.'); return; } const r = await act('uploadProof', { bookingId: b.id, fileName: file.name }, null, { role: 'DRIVER', id: me.id }); if (r.ok) setState('ok'); else { setState('fail'); setErr(r.error); } })(); } }, [pct, state]);
  if (!b) return <><Header title="Proof of Service" /><Empty title="Trip not found" /></>;
  if (state === 'ok') return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>Proof uploaded</h2><p className="m-muted">You can now complete the trip.</p><Btn onClick={() => nav.replace('dcomplete', { id: b.id })}>Continue to Complete Trip</Btn></div>;
  return (<><Header title="Proof of Service" sub={b.ref} />
    <div className="m-scroll">
      {!ready && <Banner tone="amber">Proof can be uploaded once you have marked Arrived at Destination.</Banner>}
      <p className="m-muted">Upload one photo as proof the service was delivered. Use a sample image only in this prototype.</p>
      <div className="m-photo">{file ? <div style={{ textAlign: 'center', color: 'var(--m-primary)' }}><LuImage aria-hidden style={{ fontSize: 56 }} /><div className="m-small m-strong">{file.name}</div><div className="m-hint">Synthetic placeholder image</div></div> : <div style={{ textAlign: 'center' }}><LuImage aria-hidden style={{ fontSize: 44 }} /><div>No photo selected</div></div>}</div>
      {state === 'up' && <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="m-progress"><i style={{ width: `${pct}%` }} /></div>}
      {state === 'fail' && <Banner tone="red" icon={LuTriangleAlert}>{err}</Banner>}
      {state !== 'up' && <><Btn kind="ghost" icon={LuCamera} disabled={!ready} onClick={() => choose('camera')}>Take photo</Btn><Btn kind="ghost" icon={LuImage} disabled={!ready} onClick={() => choose('gallery')}>Choose from gallery</Btn></>}
      <div style={{ flex: 1 }} />
      <Btn disabled={!file || !ready || state === 'up'} onClick={() => { setPct(0); setState('up'); }}>{state === 'fail' ? 'Retry upload' : state === 'up' ? <><span className="m-spin" />Uploading</> : 'Upload proof'}</Btn>
    </div></>);
}
export function Complete({ me, id, sheet: sh0 = false }) {
  const s = useData(), nav = useNav(), b = s.bookings.find((x) => x.id === id), t = b && R.tripFor(s, b.id), [sheet, setSheet] = useState(sh0), [done, setDone] = useState(false);
  if (!b) return <Empty title="Trip not found" />;
  const finish = async () => { const r = await act('advanceTrip', { bookingId: b.id, milestone: 'COMPLETED' }, null, { role: 'DRIVER', id: me.id }); setSheet(false); if (r.ok) setDone(true); };
  if (done || b.status === 'COMPLETED') return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>Trip completed</h2><p className="m-muted">{b.ref} is complete. Fadilah Transportation will confirm the final charges.</p><Btn onClick={() => nav.tab('dhome')}>Back to Home</Btn></div>;
  return (<><Header title="Complete Trip" sub={b.ref} /><div className="m-scroll">{t?.proof ? <Banner tone="green">Proof uploaded: {t.proof.fileName}</Banner> : <Banner tone="red">Proof of service is required before completing.</Banner>}<div className="m-card"><Route from={placeById(b.pickupId).name} to={placeById(b.dropoffId).name} /></div><div style={{ flex: 1 }} /><Btn disabled={!t?.proof} onClick={() => setSheet(true)}>Complete Trip</Btn>{!t?.proof && <Btn kind="ghost" onClick={() => nav.replace('proof', { id: b.id })}>Upload proof</Btn>}</div>
    {sheet && t?.proof && <ConfirmSheet title="Complete this trip?" label="Yes, complete trip" onConfirm={finish} onClose={() => setSheet(false)}><p className="m-muted">This marks the trip Completed. You cannot undo it.</p></ConfirmSheet>}</>);
}
export function History({ me }) {
  const s = useData(), nav = useNav(), list = trips(s, me).filter((x) => x.b.status === 'COMPLETED').sort((p, q) => q.b.pickupAt - p.b.pickupAt);
  return (<><Header title="History" back={false} /><div className="m-scroll">{list.length ? <div className="m-card flush m-list">{list.map(({ b }) => <button key={b.id} className="m-item" onClick={() => nav.push('dtrip', { id: b.id })}><span className="m-grow"><b style={{ display: 'block', fontWeight: 600 }}>{routeText(b)}</b><span className="m-muted m-small">{b.ref} · {date(b.pickupAt)}</span></span><Status label="Completed" /></button>)}</div> : <Empty icon={LuHistory} title="No completed trips" text="Finished trips appear here." />}</div></>);
}
export function Profile({ me, out: o0 = false }) {
  const s = useData(), nav = useNav(), [out, setOut] = useState(o0), v = R.vehicleOfDriver(s, me);
  return (<><Header title="Profile" back={false} /><div className="m-scroll">
    <div className="m-hero" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 6, padding: '24px 20px' }}><div className="m-avatar" aria-hidden>{me.name.split(' ').slice(0, 2).map((x) => x[0]).join('')}</div><div style={{ marginTop: 8, fontSize: 24, fontWeight: 700 }}>{me.name}</div><div style={{ color: 'var(--m-on-primary-soft)' }}>{me.email}</div><div style={{ marginTop: 10 }}><Status label={me.active ? 'Active' : 'Inactive'} /></div></div>
    <InactiveBanner me={me} />
    <ChevronRow icon={LuUser} label="Update Account" onClick={() => nav.push('daccount')} />
    <ChevronRow icon={LuIdCard} label="Licence information" onClick={() => nav.push('dlicence')} />
    <ChevronRow icon={LuCar} label="Linked vehicle" onClick={() => nav.push('dvehicle')} />
    <ChevronRow icon={LuLogOut} label="Sign Out" out onClick={() => setOut(true)} /></div>
    {out && <ConfirmSheet title="Sign out?" label="Sign Out" danger onConfirm={nav.signOut} onClose={() => setOut(false)}><p className="m-muted">You will need to sign in again to see your trips.</p></ConfirmSheet>}</>);
}
export function UpdateAccount({ me, bad = false, ok: ok0 = false }) {
  const nav = useNav(), { busy } = useStore(), [v, setV] = useState({ name: bad ? '' : me.name, phone: bad ? '12' : me.phone }), [e, setE] = useState(bad ? { name: 'Enter the full name.', phone: 'Enter a valid phone number.' } : {}), [ok, setOk] = useState(ok0);
  const save = async () => { const r = await act('updateDriverProfile', { ...v, licenceNumber: me.licenceNumber, licenceExpiry: me.licenceExpiry, licenceFile: me.licenceFile }, null, { role: 'DRIVER', id: me.id }); setE(r.fields || {}); if (r.ok) setOk(true); };
  if (ok) return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>Account updated</h2><Btn onClick={() => nav.pop()}>Back to Profile</Btn></div>;
  return (<><Header title="Update Account" /><div className="m-scroll"><Field label="Full name" error={e.name}><TextInput icon={LuUser} value={v.name} onChange={(x) => setV({ ...v, name: x })} /></Field><Field label="Phone number" error={e.phone}><TextInput icon={LuPhone} value={v.phone} onChange={(x) => setV({ ...v, phone: x })} inputMode="tel" /></Field><Field label="Email" hint="Managed by Fadilah Transportation."><div className="m-input disabled"><input value={me.email} disabled /></div></Field><Btn disabled={busy} onClick={save}>Save changes</Btn><Btn kind="ghost" onClick={() => nav.pop()}>Cancel</Btn></div></>);
}
export function Licence({ me }) {
  const s = useData(), nav = useNav(), { busy } = useStore(), [no, setNo] = useState(me.licenceNumber), [exp, setExp] = useState(dateInput(me.licenceExpiry)), [file, setFile] = useState(me.licenceFile), [e, setE] = useState({}), [ok, setOk] = useState(false);
  const st = R.expiryState(s, me.licenceExpiry);
  const save = async () => { const r = await act('updateDriverProfile', { name: me.name, phone: me.phone, licenceNumber: no, licenceExpiry: fromDateInput(exp), licenceFile: file }, null, { role: 'DRIVER', id: me.id }); setE(r.fields || {}); if (r.ok) setOk(true); };
  if (ok) return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>Licence updated</h2><Btn onClick={() => nav.pop()}>Back to Profile</Btn></div>;
  return (<><Header title="Licence information" /><div className="m-scroll">
    {st === 'expired' && <Banner tone="red">Your licence has expired. You will not be assigned trips until it is renewed.</Banner>}{st === 'soon' && <Banner tone="amber">Your licence expires soon.</Banner>}
    <Field label="Licence number" error={e.licenceNumber}><TextInput icon={LuIdCard} value={no} onChange={setNo} /></Field>
    <Field label="Expiry date" error={e.licenceExpiry}><div className="m-input"><input type="date" value={exp} onChange={(x) => setExp(x.target.value)} /></div></Field>
    <Field label="Licence image" error={e.licenceFile}><div className="m-photo" style={{ aspectRatio: '16/7' }}>{file ? <div style={{ textAlign: 'center', color: 'var(--m-primary)' }}><LuImage aria-hidden style={{ fontSize: 40 }} /><div className="m-small">{file}</div></div> : 'No image'}</div></Field>
    <Btn kind="ghost" icon={LuCamera} onClick={() => setFile(`licence-sample-new-${me.id}.jpg`)}>Replace image (sample)</Btn>
    <Btn disabled={busy} onClick={save}>Save changes</Btn></div></>);
}
export function LinkedVehicle({ me }) {
  const s = useData(), v = R.vehicleOfDriver(s, me), st = v && R.expiryState(s, v.roadtaxExpiry);
  return (<><Header title="Linked vehicle" /><div className="m-scroll">{v ? <><div className="m-card"><Facts items={[['Plate', v.plate], ['Vehicle', `${v.brand} ${v.model}`], ['Category', R.categoryOf(s, v.category).name], ['Seats', v.pax], ['Roadtax expiry', date(v.roadtaxExpiry)], ['Status', v.status === 'ACTIVE' ? 'Active' : v.status === 'MAINTENANCE' ? 'Maintenance' : 'Inactive']]} /></div>{st !== 'valid' && <Banner tone={st === 'expired' ? 'red' : 'amber'}>{st === 'expired' ? 'Roadtax has expired.' : 'Roadtax expires soon.'}</Banner>}<p className="m-hint">Vehicle details are managed by Fadilah Transportation.</p></> : <Empty icon={LuCar} title="No vehicle linked" text="Fadilah Transportation links your vehicle. You cannot receive trips until one is linked." />}</div></>);
}
