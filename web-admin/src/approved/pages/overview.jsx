import React, { useState } from 'react';
import { LuClipboardList, LuCalendarClock, LuHourglass, LuRoute, LuUserCheck, LuShieldAlert, LuChevronLeft, LuChevronRight, LuPlus } from 'react-icons/lu';
import { useData, useStore, act } from '../store.js';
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
    ['Pending bookings', pending.length, 'Awaiting confirmation', 'bookings-PENDING'],
    ['Customer verifications', verifications.length, 'Pending accounts', 'customers-PENDING'],
    ['Active trips', s.bookings.filter((b) => b.status === 'IN_PROGRESS').length, 'In progress now', 'trips-IN_PROGRESS'],
    ['Drivers free now', R.availableDriversNow(s).length, `of ${s.drivers.length} drivers`, 'drivers'],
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
      <div className="stats calm">{stats.map(([l, v, sub, to]) => <button key={l} className="stat" onClick={() => go(to)}><small>{l}</small><strong>{v}</strong><em>{sub}</em></button>)}</div>
      <div>
        <Card title="Needs attention" action={<Link to="bookings-PENDING">All pending</Link>} flush>
          <Table rowKey="k" rows={attention.slice(0, 5).map(([b, why, to]) => ({ k: b.id + why, b, why, to }))} onRow={(r) => go(r.to)} empty={{ title: 'No actions waiting' }}
            cols={[{ h: 'Booking', r: (r) => <><Link to={r.to}>{r.b.ref}</Link><small>{cust(r.b)}</small></> }, { h: 'What is needed', r: (r) => r.why }, { h: 'Pickup', r: (r) => dateTime(r.b.pickupAt) }]} />
        </Card>
      </div>
      <div className="split">
        <Card title="Upcoming trips" action={<Link to="trips">View trips</Link>} flush>
          <Table rows={upcoming} onRow={(b) => go(`trip-${b.id}`)} empty={{ title: 'No upcoming trips' }} cols={[
          { h: 'Pickup', r: (b) => dateTime(b.pickupAt) }, { h: 'Booking', r: (b) => <><Link to={`trip-${b.id}`}>{b.ref}</Link><small>{cust(b)}</small></> }, { h: 'Route', r: route },
          { h: 'Driver', r: (b) => s.drivers.find((d) => d.id === R.activeAssignment(s, b.id)?.driverId)?.name }]} />
        </Card>
        <Card title="Recent notifications" action={<Link to="notifications">View all</Link>} flush><NotificationList items={adminNotifications(s).slice(0, 4)} /></Card>
      </div>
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

export function Admins() {
  const s = useData(), { adminId } = useStore();
  const [edit, setEdit] = useState(null);
  if (s.admins.find((a) => a.id === adminId)?.role !== 'SUPER_ADMIN') return <Unauthorized />;
  return (
    <Page title="Admin Accounts" actions={<Button icon={LuPlus} onClick={() => setEdit({ name: '', email: '', phone: '', password: '', role: 'ADMIN', active: true })}>Create Admin</Button>}>
      <Card flush><Table rows={s.admins} cols={[
        { h: 'Name', r: (a) => <>{a.name}{a.id === adminId && <small>Your account</small>}</> }, { h: 'Email', r: (a) => a.email }, { h: 'Role', r: (a) => (a.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin') }, { h: 'Access', r: (a) => <ActiveBadge active={a.active} /> },
        { h: 'Actions', r: (a) => <div className="row"><Button variant="ghost" small onClick={() => setEdit(a)}>Edit</Button><Button variant="ghost" small disabled title="Account status changes are unavailable in this portal">{a.active ? 'Deactivate' : 'Activate'}</Button></div> },
      ]} /></Card>
      {edit && <AdminForm initial={edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}
function AdminForm({ initial, onClose }) {
  const f = useForm(initial);
  const save = async () => { if (f.apply(await act('saveAdmin', f.v, initial.id ? 'Admin account updated.' : 'Admin account created.'))) onClose(); };
  return (
    <Modal title={initial.id ? 'Edit Admin' : 'Create Admin'} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save}>{initial.id ? 'Save changes' : 'Create Admin'}</Button></>}>
      <Field label="Full name" error={f.errors.name}><input value={f.v.name} onChange={f.set('name')} /></Field>
      <Field label="Email" error={f.errors.email}><input type="email" value={f.v.email} onChange={f.set('email')} readOnly={Boolean(initial.id)} /></Field>
      <Field label="Role" error={f.errors.role}><input readOnly value={f.v.role === "SUPER_ADMIN" ? "Super Admin" : "Admin"} /></Field>
      <Field label="Phone number"><input value={f.v.phone || ""} onChange={f.set("phone")} /></Field>
      {!initial.id && <Field label="Password"><input type="password" autoComplete="new-password" value={f.v.password} onChange={f.set("password")} /></Field>}
    </Modal>
  );
}

export function Preferences() {
  const s = useData(), { adminId } = useStore(), me = s.admins.find((a) => a.id === adminId);
  const [editMe, setEditMe] = useState(false);
  return (
    <Page title="Settings">
      {editMe && <EditMe me={me} onClose={() => setEditMe(false)} />}
      <div className="split">
        <div>
          <Card title="Your profile" action={<Button variant="ghost" small onClick={() => setEditMe(true)}>Edit</Button>}><Facts cols={1} items={[['Name', me.name], ['Email', me.email], ['Role', me.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin']]} /></Card>
        </div>
        <Card title="Fixed business rules"><Facts cols={1} items={[['Pickup time slots', 'Every 30 minutes'], ['Reassignment', `Emergency reason required within ${REASSIGN_WINDOW_MIN} minutes of pickup. Not allowed from pickup time.`], ['Additional service time', `RM ${EXTRA_RATE_PER_MINUTE.toFixed(2)} per minute (RM ${(EXTRA_RATE_PER_MINUTE * 60).toFixed(2)} per hour)`], ['Luggage units', `Small ${LUGGAGE_UNITS.small}, medium ${LUGGAGE_UNITS.medium}, large ${LUGGAGE_UNITS.large}. Capacity is recorded on each Vehicle.`], ['Temporary reservation', 'Held until approval, rejection, cancellation or a valid booking update.']]} /><p className="hint">These rules cannot be edited. Rates per kilometre are managed on the Pricing page.</p></Card>
      </div>
    </Page>
  );
}

export function Login() {
  const { login, message } = useStore();
  const f = useForm({ email: "", password: "" });
  const [err, setErr] = useState(""), [submitting, setSubmitting] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true); setErr("");
    try { await login({ email: f.v.email.trim(), password: f.v.password }); }
    catch (failure) { setErr(failure.message); }
    finally { setSubmitting(false); }
  };
  return (
    <main className="login">
      <form onSubmit={submit}>
        <div className="brand dark"><span>D</span><strong>DilaDrive</strong></div>
        <h1>Admin sign in</h1><p className="muted">Fadilah Transportation operations</p>
        <Field label="Email"><input type="email" value={f.v.email} onChange={f.set('email')} autoComplete="username" required /></Field>
        <Field label="Password"><input type="password" value={f.v.password} onChange={f.set('password')} autoComplete="current-password" required /></Field>
        {(err || message) && <p className="err" role="alert">{err || message}</p>}
        <button className="btn primary" type="submit" disabled={submitting}>{submitting ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}

function EditMe({ me, onClose }) {
  const f = useForm({ name: me.name });
  const save = async () => { if (f.apply(await act('updateOwnAdminProfile', f.v, 'Your profile was updated.'))) onClose(); };
  return (
    <Modal title="Edit your profile" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save}>Save changes</Button></>}>
      <Field label="Full name" error={f.errors.name}><input value={f.v.name} onChange={f.set('name')} /></Field>
      <p className="hint">Email and role are managed by a Super Admin in Admin Accounts.</p>
    </Modal>
  );
}
