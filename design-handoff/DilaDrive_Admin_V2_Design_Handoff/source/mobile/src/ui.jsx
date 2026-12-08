import React, { createContext, useContext, useEffect, useId, useState } from 'react';
import { LuChevronRight, LuChevronLeft, LuBell, LuHouse, LuClipboardList, LuUser, LuPlus, LuRoute, LuHistory, LuInbox, LuTriangleAlert, LuInfo, LuCircleCheck, LuCheck, LuMinus, LuEye, LuEyeOff } from 'react-icons/lu';

export const NavCtx = createContext(null);
export const useNav = () => useContext(NavCtx);

export const Btn = ({ kind = 'primary', icon: I, children, ...p }) => <button type="button" {...p} className={`m-btn ${kind} ${p.className || ''}`}>{I && <I aria-hidden />}{children}</button>;
export const Badge = ({ tone = 'grey', children }) => <span className={`m-badge ${tone}`}>{children}</span>;
const TONE = { Pending: 'amber', Draft: 'amber', Verified: 'green', Completed: 'green', Approved: 'green', Assigned: 'blue', 'In Progress': 'blue', Issued: 'blue', Rejected: 'red', Expired: 'grey', Cancelled: 'grey', Inactive: 'grey', Superseded: 'grey' };
export const Status = ({ label }) => <Badge tone={TONE[label] || 'grey'}>{label}</Badge>;

export function Header({ title, sub, back = true, right }) {
  const nav = useNav();
  return (
    <header className="m-header">
      {back && nav.canBack && <button className="m-iconbtn plain" aria-label="Back" onClick={nav.pop}><LuChevronLeft /></button>}
      <div className="m-grow"><h1>{title}</h1>{sub && <div className="m-sub">{sub}</div>}</div>
      {right}
    </header>
  );
}
export const BellButton = ({ count }) => { const nav = useNav(); return <button className="m-iconbtn" aria-label={`Notifications, ${count} unread`} onClick={() => nav.tab('notifications')}><LuBell />{count > 0 && <span className="m-dot">{count}</span>}</button>; };

export function BottomNav({ role, unread }) {
  const nav = useNav(), cur = nav.root;
  const T = ({ id, label, I, badge }) => <button className="m-tab" aria-current={cur === id ? 'page' : undefined} onClick={() => nav.tab(id)}><I aria-hidden />{label}{badge > 0 && <span className="m-dot">{badge}</span>}</button>;
  if (role === 'DRIVER') return (
    <nav className="m-nav four" aria-label="Main"><T id="dhome" label="Home" I={LuHouse} /><T id="dtrips" label="Trips" I={LuRoute} /><T id="dhistory" label="History" I={LuHistory} /><T id="dprofile" label="Profile" I={LuUser} /></nav>
  );
  return (
    <nav className="m-nav" aria-label="Main">
      <T id="home" label="Home" I={LuHouse} /><T id="bookings" label="My Bookings" I={LuClipboardList} />
      <span><button className="m-plus" aria-label="Create Booking" onClick={() => nav.tab('create')}><LuPlus aria-hidden /></button></span>
      <T id="notifications" label="Notifications" I={LuBell} badge={unread} /><T id="profile" label="Profile" I={LuUser} />
    </nav>
  );
}

export function Sheet({ title, onClose, children }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  return <div className="m-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="m-sheet" role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</div></div>;
}
export function ConfirmSheet({ title, children, label, danger, onConfirm, onClose, busy }) {
  return <Sheet title={title} onClose={onClose}>{children}<Btn kind={danger ? 'danger' : 'primary'} disabled={busy} onClick={onConfirm}>{busy ? <span className="m-spin" /> : label}</Btn><Btn kind="ghost" onClick={onClose}>Go back</Btn></Sheet>;
}
export const Section = ({ title, link, onLink }) => <div className="m-section"><h2>{title}</h2>{link && <button className="m-link" onClick={onLink}>{link}</button>}</div>;
export const Banner = ({ tone = 'amber', icon, children, action }) => { const I = icon || (tone === 'green' ? LuCircleCheck : tone === 'blue' ? LuInfo : LuTriangleAlert); return <div className={`m-banner ${tone}`}><I aria-hidden /><div className="m-grow">{children}</div>{action}</div>; };
export const Empty = ({ icon: I = LuInbox, title, text, action }) => <div className="m-center"><I aria-hidden /><h2 style={{ fontSize: 20 }}>{title}</h2>{text && <p className="m-muted">{text}</p>}{action}</div>;
export const Skeleton = () => <div className="m-scroll" role="status" aria-label="Loading"><div className="m-skel" style={{ height: 150 }} /><div className="m-skel" style={{ height: 180 }} /><div className="m-skel" style={{ height: 90 }} /></div>;
export const ErrorState = ({ onRetry }) => <div className="m-center fail" role="alert"><LuTriangleAlert aria-hidden /><h2 style={{ fontSize: 20 }}>Could not load this screen</h2><p className="m-muted">Check your connection and try again. Nothing was changed.</p><Btn kind="ghost" onClick={onRetry}>Try again</Btn></div>;
export const ChevronRow = ({ icon: I, label, badge, onClick, out }) => <button className={`m-menu${out ? ' out' : ''}`} onClick={onClick}><span className="ic"><I aria-hidden /></span><span className="lbl">{label}</span>{badge > 0 && <span className="m-dot" style={{ position: 'static', border: 0 }}>{badge}</span>}{!out && <LuChevronRight aria-hidden style={{ color: 'var(--m-muted)', fontSize: 22 }} />}</button>;

export function Field({ label, error, hint, icon: I, children, optional }) {
  const id = useId();
  const control = React.isValidElement(children) ? React.cloneElement(children, {
    id, 'aria-invalid': !!error,
    'aria-describedby': error || hint ? id + '-feedback' : undefined,
  }) : children;
  return <div className="m-field"><label htmlFor={id} className="m-label">{label}{optional && <span className="m-muted" style={{ fontWeight: 400 }}> optional</span>}</label>{control}{error ? <p id={id + '-feedback'} className="m-err" role="alert">{error}</p> : hint && <p id={id + '-feedback'} className="m-hint">{hint}</p>}</div>;
}
export function TextInput({ icon: I, error, password, value, onChange, ...p }) {
  const [show, setShow] = useState(false);
  return (
    <div className={`m-input${error ? ' invalid' : ''}`}>{I && <I aria-hidden />}
      <input value={value} onChange={(e) => onChange(e.target.value)} type={password && !show ? 'password' : 'text'} aria-invalid={!!error} {...p} />
      {password && <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} style={{ color: 'var(--m-muted)', fontSize: 22, display: 'grid' }}>{show ? <LuEyeOff /> : <LuEye />}</button>}
    </div>
  );
}
export const Stepper = ({ value, onChange, min = 0, max = 30, label }) => <div className="m-stepper" role="group" aria-label={label}><button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}><LuMinus aria-hidden /></button><b>{value}</b><button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}><LuPlus aria-hidden /></button></div>;

export const Route = ({ from, to }) => <div className="m-route"><div className="m-line"><span className="a" /><span className="l" /><span className="b" /></div><div className="t"><span>{from}</span><span>{to}</span></div></div>;
export const Facts = ({ items }) => <dl className="m-facts">{items.filter(Boolean).map(([k, v, full]) => <div key={k} className={full ? 'full' : ''}><dt>{k}</dt><dd>{v === '' || v == null ? '—' : v}</dd></div>)}</dl>;
export { LuCheck };
