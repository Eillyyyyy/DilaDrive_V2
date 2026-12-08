import React, { useState } from 'react';
import { LuClipboardList, LuCalendarClock, LuHourglass, LuRoute, LuUserCheck, LuShieldAlert, LuChevronLeft, LuChevronRight, LuPlus } from 'react-icons/lu';
import { useData, useStore, act, signIn, resetDemo } from '../store.js';
import { go } from '../router.js';
import * as R from '../services/queries.js';
import { BOOKING_STATUS, DAY, REASSIGN_WINDOW_MIN, MIN, LUGGAGE_UNITS, EXTRA_RATE_PER_MINUTE } from '../domain/constants.js';
import { Page, Card, Table, Button, Badge, BookingBadge, ActiveBadge, Empty, Link, Modal, Confirm, Field, Select, Facts, Tabs, Unauthorized, useForm, Notice } from '../ui/components.jsx';
import { date, time, dayDate, dateTime, money, customerName, route, local, MONTHS, duration } from '../ui/format.js';
import { NotificationList, adminNotifications } from '../shell.jsx';

export function Dashboard() {
  const s = useData(), today = R.dayStart(s.now);
  const open = (b) => !['CANCELLED', 'REJECTED'].includes(b.status);
  const pending = s.bookings.filter((b) => b.status === 'PENDING');
  const verifications = s.customers.filter((c) => c.verification === 'PENDING');
  const stats = [
    ['Total Bookings', s.bookings.length, 'All statuses', LuClipboardList, 'bookings'],
    ["Today's Bookings", s.bookings.filter((b) => open(b) && R.dayStart(b.pickupAt) === today).length, 'By pickup date', LuCalendarClock, 'calendar'],
    ['Pending Bookings', pending.length, 'Awaiting confirmation', LuHourglass, 'bookings-PENDING'],
    ['Active Trips', s.bookings.filter((b) => b.status === 'IN_PROGRESS').length, 'In Progress now', LuRoute, 'trips-IN_PROGRESS'],
    ['Available Drivers', R.availableDriversNow(s).length, `of ${s.drivers.length}, free right now`, LuUserCheck, 'drivers'],
    ['Pending Verifications', verifications.length, 'Customer accounts', LuShieldAlert, 'customers-PENDING'],
  ];
  const attention = [
    ...pending.filter((b) => R.isOverdue(s, b)).map((b) => [b, 'Pickup time passed while Pending', `booking-${b.id}`]),
    ...pending.filter((b) => { const h = R.heldAssignment(s, b.id); return !R.isOverdue(s, b) && h && R.pairIssues(s, s.drivers.find((d) => d.id === h.driverId), b, b.id).length > 0; }).map((b) => [b, 'Reserved Driver or Vehicle is no longer eligible', `verify-${b.id}`]),
    ...pending.filter((b) => !R.isOverdue(s, b) && R.readiness(s, b).every((r) => r.ok)).map((b) => [b, 'Ready to verify and assign', `verify-${b.id}`]),
    ...s.bookings.filter((b) => b.status === 'ASSIGNED' && b.pickupAt > s.now && b.pickupAt - s.now <= REASSIGN_WINDOW_MIN * MIN).map((b) => [b, `Pickup in ${duration(Math.floor((b.pickupAt - s.now) / MIN))}, Driver not yet On The Way`, `trip-${b.id}`]),
    ...s.bookings.filter((b) => b.status === 'COMPLETED' && !s.invoices.some((i) => i.bookingId === b.id)).map((b) => [b, 'Completed, invoice not generated', 'documents-charges']),
  ];
  const upcoming = s.bookings.filter((b) => b.status === 'ASSIGNED').sort((a, b) => a.pickupAt - b.pickupAt).slice(0, 5);
  const recent = [...s.bookings].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const max = Math.max(1, ...Object.keys(BOOKING_STATUS).map((k) => s.bookings.filter((b) => b.status === k).length));
  const cust = (b) => customerName(s.customers.find((c) => c.id === b.customerId));
  return (
    <Page title="Dashboard" actions={<span className="muted">{dayDate(s.now)}, {time(s.now)} MYT</span>}>
      <div className="stats">{stats.map(([l, v, sub, I, to]) => <button key={l} className="stat" onClick={() => go(to)}><span className="ico"><I aria-hidden /></span><span><small>{l}</small><strong>{v}</strong><em>{sub}</em></span></button>)}</div>
      <div className="split">
        <Card title="Needs attention" flush>
          <Table rowKey="k" rows={attention.map(([b, why, to]) => ({ k: b.id + why, b, why, to }))} onRow={(r) => go(r.to)} empty={{ title: 'No actions waiting' }}
            cols={[{ h: 'Booking', r: (r) => <><Link to={r.to}>{r.b.ref}</Link><small>{cust(r.b)}</small></> }, { h: 'What is needed', r: (r) => r.why }, { h: 'Pickup', r: (r) => dateTime(r.b.pickupAt) }]} />
        </Card>
        <Card title="Booking status overview">
          <ul className="bars">{Object.entries(BOOKING_STATUS).map(([k, l]) => { const n = s.bookings.filter((b) => b.status === k).length; return <li key={k}><button onClick={() => go(`bookings-${k}`)}><span>{l}</span><i><b className={`fill-${k}`} style={{ width: `${(n / max) * 100}%` }} /></i><strong>{n}</strong></button></li>; })}</ul>
        </Card>
      </div>
      <div className="split">
        <Card title="Recent bookings" action={<Link to="bookings">View all</Link>} flush>
          <Table rows={recent} onRow={(b) => go(`booking-${b.id}`)} empty={{ title: 'No bookings yet' }} cols={[{ h: 'Booking', r: (b) => <><Link to={`booking-${b.id}`}>{b.ref}</Link><small>{cust(b)}</small></> }, { h: 'Route', r: route }, { h: 'Status', r: (b) => <BookingBadge b={b} /> }]} />
        </Card>
        <Card title="Recent notifications" action={<Link to="notifications">View all</Link>} flush><NotificationList items={adminNotifications(s).slice(0, 5)} /></Card>
      </div>
      <Card title="Upcoming trips" action={<Link to="trips">View trips</Link>} flush>
        <Table rows={upcoming} onRow={(b) => go(`trip-${b.id}`)} empty={{ title: 'No upcoming trips' }} cols={[
          { h: 'Pickup', r: (b) => dateTime(b.pickupAt) }, { h: 'Booking', r: (b) => <><Link to={`trip-${b.id}`}>{b.ref}</Link><small>{cust(b)}</small></> }, { h: 'Route', r: route },
          { h: 'Driver', r: (b) => s.drivers.find((d) => d.id === R.activeAssignment(s, b.id)?.driverId)?.name }]} />
      </Card>
    </Page>
  );
}

export function Calendar() {
  const s = useData();
  const [mode, setMode] = useState('month');
  const [cursor, setCursor] = useState(() => R.dayStart(s.now));
  const [sel, setSel] = useState(null);
  const [dayOpen, setDayOpen] = useState(null);
  const c = local(cursor), y = c.getUTCFullYear(), m = c.getUTCMonth();
  const monthStart = Date.UTC(y, m, 1) - 8 * 3600000;
  const first = mode === 'month' ? monthStart : cursor;
  const start = first - local(first).getUTCDay() * DAY;
  const weeks = mode === 'month' ? Math.ceil((local(first).getUTCDay() + new Date(Date.UTC(y, m + 1, 0)).getUTCDate()) / 7) : 1;
  const days = Array.from({ length: weeks * 7 }, (_, i) => start + i * DAY);
  const step = (dir) => setCursor(mode === 'week' ? cursor + dir * 7 * DAY : Date.UTC(y, m + dir, 1) - 8 * 3600000);
  const on = (d) => s.bookings.filter((b) => R.dayStart(b.pickupAt) === d).sort((a, b) => a.pickupAt - b.pickupAt);
  const title = mode === 'month' ? `${MONTHS[m]} ${y}` : `${date(start)} – ${date(start + 6 * DAY)}`;
  const Event = ({ b }) => <button className={`event ev-${b.status}`} onClick={() => { setDayOpen(null); setSel(b.id); }} title={`${b.ref}, ${BOOKING_STATUS[b.status]}`}><span><b>{time(b.pickupAt)}</b> {customerName(s.customers.find((x) => x.id === b.customerId))}</span>{mode === 'week' && <small>{route(b)}</small>}<small>{BOOKING_STATUS[b.status]}</small></button>;
  const b = s.bookings.find((x) => x.id === sel), a = b && R.latestAssignment(s, b.id);
  return (
    <Page title="Booking Calendar" actions={<Tabs value={mode} onChange={setMode} tabs={[['month', 'Month'], ['week', 'Week']]} />}>
      <Card flush>
        <div className="cal-bar"><div><Button variant="ghost" small aria-label="Previous" onClick={() => step(-1)} icon={LuChevronLeft} /><Button variant="ghost" small onClick={() => setCursor(R.dayStart(s.now))}>Today</Button><Button variant="ghost" small aria-label="Next" onClick={() => step(1)} icon={LuChevronRight} /></div><h2>{title}</h2><div className="legend">{Object.entries(BOOKING_STATUS).map(([k, l]) => <span key={k}><i className={`fill-${k}`} />{l}</span>)}</div></div>
        <div className="cal-scroll"><div className={`calendar ${mode}`}>
          {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => <div key={d} className="dow">{d.slice(0, 3)}</div>)}
          {days.map((d) => { const list = on(d), shown = mode === 'month' ? list.slice(0, 3) : list; return (
            <div key={d} className={`cell${mode === 'month' && local(d).getUTCMonth() !== m ? ' other' : ''}${d === R.dayStart(s.now) ? ' today' : ''}`}>
              <div className="cell-head"><span>{local(d).getUTCDate()}</span>{list.length > 0 && <em aria-label={`${list.length} bookings`}>{list.length}</em>}</div>
              {shown.map((x) => <Event key={x.id} b={x} />)}
              {list.length > shown.length && <button className="more" onClick={() => setDayOpen(d)}>+{list.length - shown.length} more</button>}
            </div>); })}
        </div></div>
      </Card>
      {dayOpen && <Modal drawer title={dayDate(dayOpen)} onClose={() => setDayOpen(null)}><div className="stack">{on(dayOpen).map((x) => <Event key={x.id} b={x} />)}</div></Modal>}
      {b && <Modal drawer title={b.ref} onClose={() => setSel(null)} footer={<Button onClick={() => go(`booking-${b.id}`)}>Open booking</Button>}>
        <p><BookingBadge b={b} /></p>
        <Facts cols={1} items={[['Customer', customerName(s.customers.find((x) => x.id === b.customerId))], ['Pickup time', dateTime(b.pickupAt)], ['Route', route(b)], ['Category', R.categoryOf(s, b.category).name], ['Passengers', b.pax], ['Estimated fare', money(b.estimatedFare)], a && ['Driver', s.drivers.find((d) => d.id === a.driverId).name]]} />
      </Modal>}
    </Page>
  );
}

export function Notifications() {
  const s = useData(), { adminId } = useStore();
  const [tab, setTab] = useState('all');
  const all = adminNotifications(s), unread = all.filter((n) => !n.readBy.includes(adminId));
  return (
    <Page title="Notifications" actions={<Button variant="ghost" disabled={!unread.length} onClick={() => act('markAllRead', {}, 'All notifications marked as read.')}>Mark all as read</Button>}>
      <Tabs value={tab} onChange={setTab} tabs={[['all', 'All', all.length], ['unread', 'Unread', unread.length]]} />
      <Card flush><NotificationList items={tab === 'all' ? all : unread} /></Card>
    </Page>
  );
}

export function Admins({ id }) {
  const s = useData(), { adminId } = useStore();
  const [edit, setEdit] = useState(() => id === 'create' ? { name: '', email: '', role: 'ADMIN', active: true } : s.admins.find((account) => account.id === id) || null);
  if (s.admins.find((a) => a.id === adminId)?.role !== 'SUPER_ADMIN') return <Unauthorized />;
  return (
    <Page title="Admin Accounts" actions={<Button icon={LuPlus} onClick={() => setEdit({ name: '', email: '', role: 'ADMIN', active: true })}>Create Admin</Button>}>
      <Card flush><Table paginate rows={s.admins} cols={[
        { h: 'Name', r: (a) => <>{a.name}{a.id === adminId && <small>Your account</small>}</> }, { h: 'Email', r: (a) => a.email }, { h: 'Role', r: (a) => (a.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin') }, { h: 'Access', r: (a) => <ActiveBadge active={a.active} /> },
        { h: 'Actions', r: (a) => <div className="row"><Button variant="ghost" small disabled={a.role === 'SUPER_ADMIN' && a.id !== adminId} onClick={() => setEdit(a)}>Edit</Button></div> },
      ]} /></Card>
      {edit && <AdminForm initial={edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}
function AdminForm({ initial, onClose }) {
  const f = useForm({ ...initial, password: '' });
  const save = async () => {
    if (!initial.id && (f.v.password.length < 12 || new TextEncoder().encode(f.v.password).length > 72)) {
      f.apply({ ok: false, fields: { password: 'Enter at least 12 characters and at most 72 UTF-8 bytes.' } });
      return;
    }
    const { password, ...account } = f.v;
    if (f.apply(await act('saveAdmin', account, initial.id ? 'Admin account updated.' : 'Admin account created.'))) onClose();
  };
  return (
    <Modal wide title={initial.id ? 'Update Admin Account' : 'Create Admin Account'} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save}>{initial.id ? 'Save changes' : 'Create Admin'}</Button></>}>
      <div className="form-grid"><Field label="Full name" error={f.errors.name}><input value={f.v.name} onChange={f.set('name')} /></Field>
      <Field label="Email" error={f.errors.email}><input type="email" value={f.v.email} readOnly={!!initial.id} onChange={f.set('email')} /></Field>
      <Field label="Phone number" optional><input type="tel" value={f.v.phone || ''} onChange={f.set('phone')} /></Field>
      {!initial.id && <Field label="Initial password" error={f.errors.password} hint="Use a synthetic password in this preview."><input type="password" autoComplete="new-password" value={f.v.password} onChange={f.set('password')} /></Field>}
      <Field label="Role"><input value={f.v.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'} readOnly /></Field>
      </div><Notice>Admin accounts start without separate verification.</Notice>
    </Modal>
  );
}

export function Preferences() {
  const s = useData(), { adminId } = useStore(), me = s.admins.find((a) => a.id === adminId);
  const [reset, setReset] = useState(false);
  return (
    <Page title="Settings">
      <div className="split">
        <div>
          <Card title="Your profile"><Facts cols={1} items={[['Name', me.name], ['Email', me.email], ['Role', me.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin']]} /></Card>
          <Card title="Demonstration data"><p>Restore the original mock records and demo clock.</p><Button variant="danger" onClick={() => setReset(true)}>Reset demo data</Button></Card>
        </div>
        <Card title="Fixed business rules"><Facts cols={1} items={[['Pickup time slots', 'Every 30 minutes'], ['Reassignment', `Emergency reason required within ${REASSIGN_WINDOW_MIN} minutes of pickup. Not allowed from pickup time.`], ['Additional service time', `RM ${EXTRA_RATE_PER_MINUTE.toFixed(2)} per minute (RM ${(EXTRA_RATE_PER_MINUTE * 60).toFixed(2)} per hour)`], ['Luggage units', `Small ${LUGGAGE_UNITS.small}, medium ${LUGGAGE_UNITS.medium}, large ${LUGGAGE_UNITS.large}. Capacity is recorded on each Vehicle.`], ['Temporary reservation', 'Held until approval, rejection, cancellation or a valid booking update.']]} /><p className="hint">These rules cannot be edited. Rates per kilometre are managed on the Pricing page.</p></Card>
      </div>
      {reset && <Confirm title="Reset demo data?" label="Reset" danger onClose={() => setReset(false)} onConfirm={() => { resetDemo(); return { ok: true }; }}><p>Every change made in this browser will be discarded.</p></Confirm>}
    </Page>
  );
}

export function Login() {
  const s = useData();
  const f = useForm({ email: 'admin@example.com', password: 'demo1234' });
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault(); setErr('');
    const a = s.admins.find((x) => x.email.toLowerCase() === f.v.email.trim().toLowerCase());
    if (!a || f.v.password.length < 6) return setErr('Incorrect email or password. Use a demo email and any password of 6 or more characters.');
    if (!a.active) return setErr('This Admin account is inactive. Contact the Super Admin.');
    signIn(a.id); go('dashboard');
  };
  return (
    <main className="login">
      <form onSubmit={submit}>
        <div className="brand dark"><span>D</span><strong>DilaDrive</strong></div>
        <h1>Admin sign in</h1><p className="muted">Fadilah Transportation operations</p>
        <Field label="Email"><input type="email" value={f.v.email} onChange={f.set('email')} autoComplete="off" /></Field>
        <Field label="Password"><input type="password" value={f.v.password} onChange={f.set('password')} autoComplete="off" /></Field>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn primary" type="submit">Sign in</button>
        <Notice>Simulated sign-in for the prototype. Do not enter a real password. Demo emails: superadmin@example.com, admin@example.com, admin2@example.com (inactive).</Notice>
      </form>
    </main>
  );
}
