import React, { useEffect, useRef, useState } from 'react';
import { LuLayoutDashboard, LuCalendarDays, LuClipboardList, LuUsers, LuIdCard, LuCarFront, LuLink2, LuRoute, LuFileText, LuFolderOpen, LuTags, LuShieldCheck, LuSettings, LuBell, LuMenu, LuPanelLeft, LuLogOut, LuFlaskConical, LuUserPlus, LuReceipt, LuReceiptText, LuRepeat } from 'react-icons/lu';
import { useData, useStore, act, signIn, setPreview } from './store.js';
import { go, useRoute } from './router.js';
import { Button, Empty, Confirm } from './ui/components.jsx';
import { ago } from './ui/format.js';

export const adminNotifications = (s) => s.notifications.filter((n) => n.to.role === 'ADMIN');
const ICONS = { REGISTRATION: LuUserPlus, BOOKING: LuClipboardList, ASSIGNMENT: LuLink2, REASSIGNMENT: LuRepeat, TRIP: LuRoute, QUOTATION: LuFileText, INVOICE: LuReceiptText, RECEIPT: LuReceipt, VERIFICATION: LuShieldCheck };

export function NotificationList({ items, onPick }) {
  const s = useData(), { adminId } = useStore();
  if (!items.length) return <Empty title="No notifications" />;
  return <ul className="notes">{items.map((n) => { const I = ICONS[n.type] || LuBell, unread = !n.readBy.includes(adminId); return (
    <li key={n.id}><button className={unread ? 'unread' : ''} onClick={() => { if (unread) act('markRead', { id: n.id }); onPick?.(); go(n.target); }}>
      <span className="ico"><I aria-hidden /></span>
      <span><strong>{n.title}</strong><span>{n.desc}</span><small>{ago(n.at, s.now)} · {unread ? 'Unread' : 'Read'}</small></span>
    </button></li>); })}</ul>;
}

const NAV = [
  ['Overview', [['dashboard', 'Dashboard', LuLayoutDashboard], ['calendar', 'Booking Calendar', LuCalendarDays]]],
  ['Operations', [['bookings', 'Bookings', LuClipboardList, ['booking', 'verify']], ['assignments', 'Assignments', LuLink2, ['assignment']], ['trips', 'Trips', LuRoute, ['trip']]]],
  ['Management', [['customers', 'Customers', LuUsers, ['customer']], ['drivers', 'Drivers', LuIdCard, ['driver', 'driverform']], ['vehicles', 'Vehicles', LuCarFront, ['vehicle', 'vehicleform']]]],
  ['Business', [['quotations', 'Quotations', LuFileText, ['quotation', 'quoteform']], ['documents', 'Business Documents', LuFolderOpen, ['invoice', 'po', 'receipt']], ['pricing', 'Pricing', LuTags]]],
  ['Administration', [['admins', 'Admin Accounts', LuShieldCheck], ['preferences', 'Settings', LuSettings]]],
];

function Menu({ button, children, label }) {
  const [open, setOpen] = useState(false), ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!ref.current.contains(e.target)) setOpen(false); }, esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  return <div className="menu" ref={ref}><button className="menu-btn" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{button}</button>{open && <div className="popover">{children(() => setOpen(false))}</div>}</div>;
}

export function Shell({ children, onDemo }) {
  const s = useData(), { adminId, preview } = useStore(), route = useRoute();
  const [collapsed, setCollapsed] = useState(false), [mobile, setMobile] = useState(false), [out, setOut] = useState(false);
  const me = s.admins.find((a) => a.id === adminId);
  const unread = adminNotifications(s).filter((n) => !n.readBy.includes(adminId));
  const pending = { bookings: s.bookings.filter((b) => b.status === 'PENDING').length, customers: s.customers.filter((c) => c.verification === 'PENDING').length };
  const initials = me.name.split(' ').slice(0, 2).map((w) => w[0]).join('');
  return (
    <div className={`shell${collapsed ? ' collapsed' : ''}${mobile ? ' mobile-open' : ''}`}>
      {out && <Confirm title="Log out?" label="Log out" onConfirm={() => { signIn(null); return { ok: true }; }} onClose={() => setOut(false)}><p>You will need to sign in again to use the portal.</p></Confirm>}
      <aside>
        <div className="brand"><span>D</span><strong>DilaDrive<small>Fadilah Transportation</small></strong></div>
        <nav aria-label="Main">{NAV.map(([group, items]) => <div key={group} className="nav-group"><p>{group}</p>{items.filter(([k]) => k !== 'admins' || me.role === 'SUPER_ADMIN').map(([k, l, I, kids]) => { const on = route.name === k || kids?.includes(route.name); return (
          <a key={k} href={`#${k}`} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} title={l} onClick={(e) => { e.preventDefault(); setMobile(false); go(k); }}><I aria-hidden /><span>{l}</span>{pending[k] > 0 && <em aria-label={`${pending[k]} pending`}>{pending[k]}</em>}</a>); })}</div>)}</nav>
        <button className="collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}><LuPanelLeft aria-hidden /><span>Collapse</span></button>
      </aside>
      <div className="scrim" onClick={() => setMobile(false)} />
      <div className="main">
        <header className="top">
          <button className="icon-btn hamburger" onClick={() => setMobile(true)} aria-label="Open menu"><LuMenu /></button>
          <span className="proto">Prototype · mock data</span>
          <div className="grow" />
          <Button variant="demo" small icon={LuFlaskConical} onClick={onDemo}><span className="hide-s">Demo controls</span><span className="show-s">Demo</span></Button>
          <Menu label={`Notifications, ${unread.length} unread`} button={<><LuBell aria-hidden />{unread.length > 0 && <em>{unread.length > 99 ? '99+' : unread.length}</em>}</>}>{(close) => <div className="bell">
            <header><strong>Notifications</strong><button className="link" disabled={!unread.length} onClick={() => act('markAllRead', {})}>Mark all read</button></header>
            <NotificationList items={adminNotifications(s).slice(0, 6)} onPick={close} />
            <button className="link all" onClick={() => { close(); go('notifications'); }}>View all notifications</button>
          </div>}</Menu>
          <Menu label="Profile menu" button={<><span className="avatar">{initials}</span><span className="who hide-s">{me.name}<small>{me.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'}</small></span></>}>{(close) => <div className="profile">
            <p><strong>{me.name}</strong><small>{me.email}</small></p>
            <button onClick={() => { close(); go('preferences'); }}><LuSettings aria-hidden />Settings</button>
            <button onClick={() => setOut(true)}><LuLogOut aria-hidden />Log out</button>
          </div>}</Menu>
        </header>
        {preview !== 'normal' && <div className="preview-bar">Previewing the {preview} state. <button className="link" onClick={() => setPreview('normal')}>Return to normal</button></div>}
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
