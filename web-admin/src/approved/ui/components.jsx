import React, { useEffect, useId, useRef, useState } from 'react';
import { LuX, LuInbox, LuLock, LuTriangleAlert, LuInfo, LuFileText, LuCheck, LuUpload, LuSearch, LuChevronRight } from 'react-icons/lu';
import { BOOKING_STATUS, ASSIGNMENT_STATUS, VERIFICATION, QUOTE_STATUS, VEHICLE_STATUS, MILESTONES, MILESTONE_LABELS } from '../domain/constants.js';
import * as R from '../services/queries.js';
import { useStore, readFile, download } from '../store.js';
import { go } from '../router.js';
import { date, dateTime, money, km } from './format.js';

export const Button = ({ variant = 'primary', small, icon: I, children, ...p }) => (
  <button type="button" {...p} className={`btn ${variant}${small ? ' small' : ''} ${p.className || ''}`}>{I && <I aria-hidden />}{children}</button>
);
export const Link = ({ to, children, className = 'link' }) => <a className={className} href={`#${to}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); go(to); }}>{children}</a>;

const TONES = { Pending: 'amber', Draft: 'amber', Held: 'amber', Maintenance: 'amber', Verified: 'green', Completed: 'green', Approved: 'green', Active: 'green', Confirmed: 'green', Assigned: 'blue', 'In Progress': 'blue', Issued: 'blue', Rejected: 'red', Expired: 'grey', Cancelled: 'grey', Inactive: 'grey', Released: 'grey', Reassigned: 'grey', Superseded: 'grey' };
export const Badge = ({ label, tone }) => <span className={`badge ${tone || TONES[label] || 'grey'}`}>{label}</span>;
export const BookingBadge = ({ b }) => <Badge label={BOOKING_STATUS[b.status]} />;
export const VerifyBadge = ({ c }) => <Badge label={VERIFICATION[c.verification]} />;
export const ActiveBadge = ({ active }) => <Badge label={active ? 'Active' : 'Inactive'} />;
export const AssignmentBadge = ({ a }) => <Badge label={ASSIGNMENT_STATUS[a.status]} />;
export const VehicleBadge = ({ v }) => <Badge label={VEHICLE_STATUS[v.status]} />;
export const QuoteBadge = ({ s, q }) => <Badge label={QUOTE_STATUS[R.quoteState(s, q)]} />;
export const Expiry = ({ s, ts }) => { const st = R.expiryState(s, ts); return <span className="expiry">{date(ts)} <Badge label={st === 'expired' ? 'Expired' : st === 'soon' ? 'Expires soon' : 'Valid'} tone={st === 'expired' ? 'red' : st === 'soon' ? 'amber' : 'green'} /></span>; };

export const Page = ({ title, crumbs = [], actions, badge, children }) => (
  <>
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="dashboard">Home</Link>{crumbs.map(([l, to]) => <React.Fragment key={l}><LuChevronRight aria-hidden />{to ? <Link to={to}>{l}</Link> : <span>{l}</span>}</React.Fragment>)}<LuChevronRight aria-hidden /><span aria-current="page">{title}</span></nav>
    <div className="page-head"><h1>{title} {badge}</h1><div className="actions">{actions}</div></div>
    {children}
  </>
);
export const Card = ({ title, action, children, flush, className = '' }) => (
  <section className={`card ${className}`}>{title && <header><h2>{title}</h2>{action}</header>}<div className={flush ? 'flush' : 'body'}>{children}</div></section>
);
export const Facts = ({ items, cols }) => <dl className={`facts${cols === 1 ? ' one' : ''}`}>{items.filter(Boolean).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v === '' || v == null ? '—' : v}</dd></div>)}</dl>;
export const Empty = ({ title, text, action }) => <div className="state"><LuInbox aria-hidden /><strong>{title}</strong>{text && <p>{text}</p>}{action}</div>;
export const Unauthorized = ({ text = 'Only a Super Admin can open this page.' }) => <div className="state card"><LuLock aria-hidden /><strong>Unauthorized access</strong><p>{text}</p><Button onClick={() => go('dashboard')}>Back to Dashboard</Button></div>;
export const NotFound = ({ what, to }) => <div className="state card"><LuInbox aria-hidden /><strong>{what} not found</strong><p>The record is not in the current demonstration data.</p><Button onClick={() => go(to)}>Back to list</Button></div>;
export const Loading = () => <div role="status" aria-label="Loading" className="skeletons"><div className="sk short" /><div className="sk tall" /><div className="sk tall" /></div>;
export const ErrorState = ({ onRetry }) => <div className="state card" role="alert"><LuTriangleAlert aria-hidden /><strong>This page could not be loaded</strong><p>Check your connection and try again.</p><Button onClick={onRetry}>Try again</Button></div>;
export const Notice = ({ tone = 'info', children, action }) => <div className={`notice ${tone}`}>{tone === 'info' ? <LuInfo aria-hidden /> : tone === 'green' ? <LuCheck aria-hidden /> : <LuTriangleAlert aria-hidden />}<div>{children}</div>{action}</div>;

export function Table({ cols, rows, onRow, empty = { title: 'Nothing here yet' }, rowKey = 'id' }) {
  if (!rows.length) return <Empty {...empty} />;
  return (
    <div className="table-wrap"><table>
      <thead><tr>{cols.map((c) => <th key={c.h} className={c.num ? 'num' : ''}>{c.h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r[rowKey]} className={onRow ? 'click' : ''} tabIndex={onRow ? 0 : undefined} onClick={onRow ? () => onRow(r) : undefined} onKeyDown={onRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r); } : undefined}>
          {cols.map((c) => <td key={c.h} className={c.num ? 'num' : ''}>{c.r(r)}</td>)}
        </tr>))}</tbody>
    </table></div>
  );
}
export const Tabs = ({ tabs, value, onChange }) => (
  <div className="tabs" role="tablist">{tabs.map(([id, label, count]) => <button key={id} role="tab" aria-selected={value === id} onClick={() => onChange(id)}>{label}{count != null && <span>{count}</span>}</button>)}</div>
);
export const Search = ({ value, onChange, placeholder }) => <label className="search"><LuSearch aria-hidden /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>;
export const Select = ({ value, onChange, options, label, ...p }) => <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} {...p}>{options.map(([v, l, disabled]) => <option key={v} value={v} disabled={disabled}>{l}</option>)}</select>;

export function Field({ label, error, hint, optional, children }) {
  const id = useId();
  return (
    <div className={`field${error ? ' invalid' : ''}`}>
      <label htmlFor={id}>{label}{optional && <em> optional</em>}</label>
      {React.cloneElement(children, { id, 'aria-invalid': !!error })}
      {error ? <p className="err" role="alert">{error}</p> : hint && <p className="hint">{hint}</p>}
    </div>
  );
}
/** Local form state with field errors returned by the domain rules. */
export function useForm(initial) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => { const val = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e; setV((x) => ({ ...x, [k]: val })); setErrors((x) => ({ ...x, [k]: undefined })); };
  return { v, set, errors, apply: (r) => { setErrors(r.fields || {}); return r.ok; } };
}

export function Modal({ title, onClose, children, footer, wide, drawer }) {
  const ref = useRef(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement; ref.current.focus();
    const key = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); prev?.focus?.(); };
  }, []);
  return (
    <div className={`overlay${drawer ? ' side' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={drawer ? 'drawer' : `modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <header><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><LuX /></button></header>
        <div className="content">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  );
}
export function Confirm({ title, children, label, danger, reason, disabled, onConfirm, onClose }) {
  const f = useForm({ reason: '' }), { busy } = useStore();
  return (
    <Modal title={title} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Go back</Button><Button variant={danger ? 'danger' : 'primary'} disabled={disabled || busy} onClick={async () => { const r = await onConfirm(f.v.reason.trim()); if (f.apply(r)) onClose(); }}>{busy ? 'Working…' : label}</Button></>}>
      {children}
      {reason && <Field label={reason} error={f.errors.reason}><textarea rows={3} value={f.v.reason} onChange={f.set('reason')} /></Field>}
    </Modal>
  );
}


export function DocPreview({ kind, file }) {
  const [open, setOpen] = useState(false), [url, setUrl] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    if (!open || !file?.path) return;
    let disposed = false, href;
    setError(''); setUrl(null);
    readFile(file.path).then(({ blob }) => {
      if (!disposed) { href = URL.createObjectURL(blob); setUrl(href); }
    }).catch(failure => { if (!disposed) setError(failure.message); });
    return () => { disposed = true; if (href) URL.revokeObjectURL(href); };
  }, [open,file?.path]);
  if (!file) return <div className="doc none"><LuFileText aria-hidden /><span><strong>{kind}</strong>No file attached</span></div>;
  return <>
    <button className="doc" onClick={() => setOpen(true)}><LuFileText aria-hidden /><span><strong>{kind}</strong>{file.name}</span><em>Preview</em></button>
    {open && <Modal title={kind + " preview"} onClose={() => setOpen(false)} footer={<Button variant="ghost" onClick={() => download(file.path,file.name)}>Download</Button>}>
      {error ? <p className="err" role="alert">{error}</p> : url ?
        (file.name?.endsWith('.pdf') ? <iframe title={kind} src={url} width="100%" height="460" /> :
          <img src={url} alt={kind} style={{ maxWidth: '100%' }} />) : <Loading />}
    </Modal>}
  </>;
}
export function DocField({ label, value, onChange, error, optional, readOnly, accept = 'image/*' }) {
  return <div className={error ? "field invalid" : "field"}>
    <span className="label">{label}{optional && <em> optional</em>}</span>
    <div className="docfield">
      {!readOnly && <label className="btn ghost small"><LuUpload aria-hidden />Choose file<input type="file" accept={accept} aria-label={label + ' file'} onChange={e => { const f = e.target.files?.[0]; if (f) onChange(f); }} /></label>}
      <span>{value?.name || 'No file attached'}</span>
    </div>
    {error && <p className="err" role="alert">{error}</p>}
  </div>;
}
export function MapPreview({ b }) {
  const gridId = useId();
  const stops = [b.pickup, b.dropoff];
  const located = stops.every(stop => Number.isFinite(stop?.latitude) && Number.isFinite(stop?.longitude));
  const longitude = located ? (stops[0].longitude + stops[1].longitude) / 2 : 0;
  const latitude = located ? (stops[0].latitude + stops[1].latitude) / 2 : 0;
  const span = located ? Math.max(Math.abs(stops[0].longitude - stops[1].longitude), Math.abs(stops[0].latitude - stops[1].latitude) * 2.38, .001) : 1;
  return <figure className="map">
    <svg viewBox="0 0 600 252" role="img" aria-label="Pickup and drop-off positions. Road geometry unavailable.">
      <defs><pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse"><path className="map-grid" d="M24 0H0V24" fill="none" /></pattern></defs>
      <rect className="map-land" width="600" height="252" />
      <rect width="600" height="252" fill={'url(#' + gridId + ')'} />
      {located && stops.map((stop,i) => {
        const x=300 + (stop.longitude-longitude)/span*500, y=126 - (stop.latitude-latitude)/span*500;
        return <g key={i}><circle className={i ? 'map-b' : 'map-a'} cx={x} cy={y} r="9" strokeWidth="3" />
          <text className="map-text" x={x} y={y+3.5} fontSize="10" textAnchor="middle" fontWeight="700">{i ? 'B' : 'A'}</text></g>;
      })}
    </svg>
    <figcaption><span><b>A</b> {R.placeById(b.pickupId).name}</span><span><b>B</b> {R.placeById(b.dropoffId).name}</span>
      <span>Stored route estimate: {km(b.distanceKm)}, about {b.durationMinutes} min. Road geometry unavailable.</span></figcaption>
  </figure>;
}
export function Timeline({ trip }) {
  const done = trip?.milestones || [];
  return (
    <ol className="timeline">{MILESTONES.map((m, i) => (
      <li key={m} className={done[i] ? 'done' : i === done.length && trip ? 'next' : ''}><span className="dot">{done[i] ? <LuCheck aria-hidden /> : i + 1}</span><div><strong>{MILESTONE_LABELS[m]}</strong><small>{done[i] ? dateTime(done[i].at) : i === done.length && trip ? 'Next' : 'Not yet'}</small></div></li>
    ))}</ol>
  );
}
export const FareLines = ({ lines, totalLabel = 'Total' }) => (
  <table className="lines"><tbody>{lines.map((l, i) => <tr key={i}><td>{l.label}</td><td className="num">{money(l.amount)}</td></tr>)}<tr className="total"><td>{totalLabel}</td><td className="num">{money(R.total(lines))}</td></tr></tbody></table>
);
