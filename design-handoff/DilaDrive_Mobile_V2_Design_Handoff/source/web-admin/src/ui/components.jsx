import React, { useEffect, useId, useRef, useState } from 'react';
import { LuX, LuInbox, LuLock, LuTriangleAlert, LuInfo, LuFileText, LuCheck, LuUpload, LuSearch, LuChevronRight } from 'react-icons/lu';
import { BOOKING_STATUS, ASSIGNMENT_STATUS, VERIFICATION, QUOTE_STATUS, VEHICLE_STATUS, MILESTONES, MILESTONE_LABELS } from '../domain/constants.js';
import * as R from '../services/queries.js';
import { useStore } from '../store.js';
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
export const ErrorState = ({ onRetry }) => <div className="state card" role="alert"><LuTriangleAlert aria-hidden /><strong>This page could not be loaded</strong><p>Simulated connection error. No data was changed.</p><Button onClick={onRetry}>Try again</Button></div>;
export const Notice = ({ tone = 'info', children, action }) => <div className={`notice ${tone}`}>{tone === 'info' ? <LuInfo aria-hidden /> : tone === 'green' ? <LuCheck aria-hidden /> : <LuTriangleAlert aria-hidden />}<div>{children}</div>{action}</div>;

export function Table({ cols, rows, onRow, empty = { title: 'Nothing here yet' }, rowKey = 'id', paginate = false }) {
  const [page, setPage] = useState(1), [size, setSize] = useState(5);
  const total = rows.length, last = Math.max(1, Math.ceil(total / size)), current = Math.min(page, last);
  useEffect(() => { if (paginate) setPage(1); }, [rows, paginate]);
  const visible = paginate ? rows.slice((current - 1) * size, current * size) : rows;
  return (
    <>{!total ? <Empty {...empty} /> : <div className="table-wrap"><table>
      <thead><tr>{cols.map((c) => <th key={c.h} className={c.num ? 'num' : ''}>{c.h}</th>)}</tr></thead>
      <tbody>{visible.map((r) => (
        <tr key={r[rowKey]} className={onRow ? 'click' : ''} tabIndex={onRow ? 0 : undefined} onClick={onRow ? () => onRow(r) : undefined} onKeyDown={onRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r); } : undefined}>
          {cols.map((c) => <td key={c.h} className={c.num ? 'num' : ''}>{c.r(r)}</td>)}
        </tr>))}</tbody>
    </table></div>}
    {paginate && <div className="pagination" aria-label="Pagination">
      <span>{total} records</span>
      <label>Page size <Select value={size} onChange={(value) => { setSize(Number(value)); setPage(1); }} options={[[5, '5'], [10, '10'], [25, '25']]} /></label>
      <Button variant="ghost" small disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</Button>
      <span aria-live="polite">Page {current} of {last}</span>
      <Button variant="ghost" small disabled={current === last} onClick={() => setPage(current + 1)}>Next</Button>
    </div>}</>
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
    const dialog = ref.current, root = dialog.getRootNode(), prev = root.activeElement;
    dialog.focus();
    const key = (e) => {
      if (Array.from(root.querySelectorAll('[aria-modal="true"]')).at(-1) !== dialog) return;
      if (e.key === 'Escape') { e.preventDefault(); close.current(); }
      if (e.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')];
      const first = controls[0], last = controls.at(-1);
      if (!first) { e.preventDefault(); return; }
      if (e.shiftKey && (root.activeElement === first || root.activeElement === dialog)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && root.activeElement === last) { e.preventDefault(); first.focus(); }
    };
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

function SampleDoc({ kind, file }) {
  return <div className="sample"><span className="mark">DEMO SAMPLE</span><strong>{kind}</strong><i /><i /><i className="s" /><i /><i className="s" /><small>{file}</small></div>;
}
export function DocPreview({ kind, file }) {
  const [open, setOpen] = useState(false);
  if (!file) return <div className="doc none"><LuFileText aria-hidden /><span><strong>{kind}</strong>No file attached</span></div>;
  return (<>
    <button className="doc" onClick={() => setOpen(true)}><LuFileText aria-hidden /><span><strong>{kind}</strong>{file}</span><em>Preview</em></button>
    {open && <Modal title={`${kind} preview`} onClose={() => setOpen(false)}><SampleDoc kind={kind} file={file} /><p className="hint">Synthetic placeholder. No real identity or business document is stored.</p></Modal>}
  </>);
}
export function DocField({ label, value, onChange, error, sample, optional }) {
  return (
    <div className={`field${error ? ' invalid' : ''}`}>
      <span className="label">{label}{optional && <em> optional</em>}</span>
      <div className="docfield">
        <label className="btn ghost small"><LuUpload aria-hidden />Choose file<input type="file" accept="image/*,.pdf" aria-label={`${label} file`} onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange(f.name); }} /></label>
        <Button variant="ghost" small onClick={() => onChange(sample)}>Use synthetic sample</Button>
        {!value && <span>No file attached</span>}
      </div>
      {value && <DocPreview kind={label} file={value} />}
      {error ? <p className="err" role="alert">{error}</p> : <p className="hint">Simulated upload. Only the file name is kept.</p>}
    </div>
  );
}

const pos = (p) => { const x = 40 + ((p.lon - 101.0) / 1.35) * 560; const y = 24 + ((4.7 - p.lat) / 2.6) * 232; return [x, y]; };
export function MapPreview({ b }) {
  const a = R.placeById(b.pickupId), z = R.placeById(b.dropoffId);
  // Zoom the schematic to the two points.
  const pts = [pos(a), pos(z)], xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const w = Math.max(Math.max(...xs) - Math.min(...xs) + 60, 90), h = Math.max(Math.max(...ys) - Math.min(...ys) + 40, w * 0.42), vw = Math.max(w, h / 0.42);
  const cx = (xs[0] + xs[1]) / 2, cy = (ys[0] + ys[1]) / 2, k = vw / 600;
  const mx = cx - (ys[1] - ys[0]) * 0.15, my = cy + (xs[1] - xs[0]) * 0.15;
  return (
    <figure className="map">
      <svg viewBox={`${cx - vw / 2} ${cy - h / 2} ${vw} ${h}`} role="img" aria-label={`Mock map from ${a.name} to ${z.name}`}>
        <defs><pattern id="grid" width={24 * k} height={24 * k} patternUnits="userSpaceOnUse"><path className="map-grid" d={`M${24 * k} 0H0V${24 * k}`} fill="none" strokeWidth={k} /></pattern></defs>
        <rect className="map-land" x={cx - vw} y={cy - h} width={vw * 2} height={h * 2} /><rect x={cx - vw} y={cy - h} width={vw * 2} height={h * 2} fill="url(#grid)" />
        {R.PLACES.map((p) => { const [x, y] = pos(p); return <circle key={p.id} className="map-poi" cx={x} cy={y} r={2.5 * k} />; })}
        <path className="map-route" d={`M${pts[0]}Q${mx},${my} ${pts[1]}`} fill="none" strokeWidth={4 * k} strokeLinecap="round" />
        {pts.map(([x, y], i) => <g key={i}><circle className={i ? 'map-b' : 'map-a'} cx={x} cy={y} r={9 * k} strokeWidth={3 * k} /><text className="map-text" x={x} y={y + 3.5 * k} fontSize={10 * k} textAnchor="middle" fontWeight="700">{i ? 'B' : 'A'}</text></g>)}
      </svg>
      <figcaption><span><b>A</b> {a.name}, {a.area}</span><span><b>B</b> {z.name}, {z.area}</span><span>Mock route estimate: {km(b.distanceKm)}, about {b.durationMinutes} min</span></figcaption>
    </figure>
  );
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
