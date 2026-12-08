import React, { useState } from 'react';
import { LuPlus, LuReceipt } from 'react-icons/lu';
import { useData, useStore, act } from '../store.js';
import { go } from '../router.js';
import * as R from '../services/queries.js';
import { QUOTE_STATUS, COMPANY, EXTRA_RATE_PER_MINUTE, DAY } from '../domain/constants.js';
import { Page, Card, Table, Tabs, Search, Select, Button, Link, Badge, QuoteBadge, Facts, DocPreview, DocField, Field, Notice, Confirm, Modal, NotFound, Empty, FareLines, useForm } from '../ui/components.jsx';
import { date, dateTime, money, km, customerName, route, dateInput, fromDateInput } from '../ui/format.js';

const booking = (s, id) => s.bookings.find((b) => b.id === id);
const cust = (s, b) => s.customers.find((c) => c.id === b.customerId);

export function Quotations() {
  const s = useData();
  const [tab, setTab] = useState('ALL'), [q, setQ] = useState(''), [pick, setPick] = useState(false);
  const all = s.quotations.map((x) => ({ ...x, b: booking(s, x.bookingId) }));
  const rows = all.filter((x) => (tab === 'ALL' || R.quoteState(s, x) === tab) && `${x.no} ${x.b.ref} ${customerName(cust(s, x.b))}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.createdAt - a.createdAt);
  const open = s.bookings.filter((b) => b.status === 'PENDING' && !R.openQuote(s, b.id) && b.pickupAt > s.now);
  const waiting = s.bookings.filter((b) => b.status === 'PENDING' && b.quotationRequested && !R.openQuote(s, b.id));
  return (
    <Page title="Quotations" actions={<Button icon={LuPlus} onClick={() => setPick(true)}>Create quotation</Button>}>
      {waiting.length > 0 && <Notice tone="amber">Requested by Customers and waiting: {waiting.map((b, i) => <React.Fragment key={b.id}>{i > 0 && ', '}<Link to={`quoteform-${b.id}`}>{b.ref}</Link></React.Fragment>)}</Notice>}
      <Tabs value={tab} onChange={setTab} tabs={[['ALL', 'All', all.length], ...Object.entries(QUOTE_STATUS).map(([k, l]) => [k, l, all.filter((x) => R.quoteState(s, x) === k).length])]} />
      <Card flush><div className="filters"><Search value={q} onChange={setQ} placeholder="Search quotation, booking or customer" /></div>
        <Table paginate rows={rows} onRow={(x) => go(`quotation-${x.id}`)} empty={{ title: 'No quotations here' }} cols={[
          { h: 'Quotation', r: (x) => <><Link to={`quotation-${x.id}`}>{x.no}</Link><small>{customerName(cust(s, x.b))}</small></> }, { h: 'Booking', r: (x) => x.b.ref }, { h: 'Total', num: true, r: (x) => money(x.total) }, { h: 'Valid until', r: (x) => date(x.validUntil) },
          { h: 'Customer response', r: (x) => (x.respondedAt ? `${x.status === 'REJECTED' ? 'Rejected' : 'Approved'} ${date(x.respondedAt)}` : R.quoteState(s, x) === 'ISSUED' ? 'Awaiting response' : '—') }, { h: 'Status', r: (x) => <QuoteBadge s={s} q={x} /> },
        ]} /></Card>
      {pick && <Modal title="Create quotation for a booking" onClose={() => setPick(false)}>{open.length ? <div className="stack">{open.map((b) => <button key={b.id} className="doc" onClick={() => go(`quoteform-${b.id}`)}><span><strong>{b.ref} · {customerName(cust(s, b))}</strong>{route(b)}, {dateTime(b.pickupAt)}</span>{b.quotationRequested && <Badge label="Requested" tone="amber" />}</button>)}</div> : <Empty title="No eligible bookings" text="Every Pending booking already has an open quotation." />}</Modal>}
    </Page>
  );
}

export function QuoteForm({ id }) {
  const s = useData();
  const q = s.quotations.find((x) => x.id === id), b = booking(s, q ? q.bookingId : id);
  if (!b) return <NotFound what="Booking" to="quotations" />;
  const existing = q || R.openQuote(s, b.id);
  if ((q && q.status !== 'DRAFT') || (!q && existing) || b.status !== 'PENDING') return <Page title="Quotation is locked" crumbs={[['Quotations', 'quotations']]}><Card><Empty title="This quotation cannot be edited" text="Only Draft quotations for Pending bookings can be changed." action={<Button onClick={() => go(existing ? `quotation-${existing.id}` : 'quotations')}>View quotation</Button>} /></Card></Page>;
  return <QuoteFormBody key={id} s={s} b={b} q={q} />;
}
function QuoteFormBody({ s, b, q }) {
  const { busy } = useStore();
  const f = useForm({ validUntil: q ? R.dayStart(q.validUntil) : 0, terms: q?.terms || `Fare is based on the stated route. Actual toll, parking and additional service minutes (RM ${EXTRA_RATE_PER_MINUTE.toFixed(2)} per minute) are charged on the invoice.` });
  const lines = [{ label: `Base fare (${km(b.distanceKm)} × RM ${b.rate.toFixed(2)})`, amount: b.estimatedFare }];
  const save = async () => { const r = await act('saveQuotation', { id: q?.id, bookingId: b.id, ...f.v }, 'Draft quotation saved.'); if (f.apply(r)) go(`quotation-${r.result.id}`); };
  return (
    <Page title={q ? `Edit ${q.no}` : 'Create quotation'} crumbs={[['Quotations', 'quotations']]}>
      <div className="split wide-left">
        <div>
          <Card title="Booking"><Facts items={[['Reference', b.ref], ['Customer', customerName(cust(s, b))], ['Service date', dateTime(b.pickupAt)], ['Category', R.categoryOf(s, b.category).name], ['Route', route(b)]]} /></Card>
          <Card title="Validity and terms"><Field label="Valid until" error={f.errors.validUntil}><input type="date" min={dateInput(s.now)} value={dateInput(f.v.validUntil)} onChange={(e) => f.set('validUntil')(fromDateInput(e.target.value))} /></Field><Field label="Terms and conditions" error={f.errors.terms}><textarea rows={4} value={f.v.terms} onChange={f.set('terms')} /></Field></Card>
        </div>
        <div className="sticky"><Card title="Quotation amount"><FareLines lines={lines} /><p className="hint">Equals the booking's stored estimated fare. Surcharges cannot be added.</p><Button className="block" disabled={busy} onClick={save}>Save draft</Button><Button className="block" variant="ghost" onClick={() => go(`booking-${b.id}`)}>Cancel</Button></Card></div>
      </div>
    </Page>
  );
}

const Letterhead = ({ title, no, meta }) => <div className="letterhead"><div><strong>{COMPANY.name}</strong><span>{COMPANY.address}</span><span>Registration {COMPANY.regNo}</span><span>{COMPANY.phone} · {COMPANY.email}</span></div><div><h2>{title}</h2><strong>{no}</strong>{meta.map((m) => <span key={m}>{m}</span>)}</div></div>;
const BillTo = ({ c }) => <div><small>Customer</small><strong>{customerName(c)}</strong>{c.company && <><span>{c.company.regNo}</span><span>{c.company.address}</span><span>Attention: {c.company.contact}</span></>}<span>{c.email}</span><span>{c.phone}</span></div>;
const TripBlock = ({ s, b }) => <div><small>Booking {b.ref}</small><strong>{dateTime(b.pickupAt)}</strong><span>From: {R.placeById(b.pickupId).name}</span><span>To: {R.placeById(b.dropoffId).name}</span><span>{R.categoryOf(s, b.category).name}, {b.pax} passengers, {km(b.distanceKm)}</span></div>;

export function QuotationDetail({ id }) {
  const s = useData();
  const [issue, setIssue] = useState(false);
  const q = s.quotations.find((x) => x.id === id);
  if (!q) return <NotFound what="Quotation" to="quotations" />;
  const live = booking(s, q.bookingId), b = q.snapshot?.booking || live, c = q.snapshot?.customer || cust(s, live), st = R.quoteState(s, q);
  return (
    <Page title={q.no} crumbs={[['Quotations', 'quotations']]} badge={<QuoteBadge s={s} q={q} />} actions={<>
      <Button variant="ghost" onClick={() => go(`booking-${live.id}`)}>View booking</Button>
      {q.status === 'DRAFT' && live.status === 'PENDING' && <><Button variant="ghost" onClick={() => go(`quoteform-${q.id}`)}>Edit draft</Button><Button onClick={() => setIssue(true)}>Issue quotation</Button></>}
      {['REJECTED', 'EXPIRED', 'SUPERSEDED'].includes(st) && live.status === 'PENDING' && !R.openQuote(s, live.id) && <Button onClick={() => go(`quoteform-${live.id}`)}>Create new quotation</Button>}
    </>}>
      {st === 'ISSUED' && <Notice>Awaiting the Customer's response. Issued quotations are locked.</Notice>}
      {st === 'APPROVED' && <Notice tone="green">Approved by the Customer on {dateTime(q.respondedAt)}.</Notice>}
      {st === 'REJECTED' && <Notice tone="red">Rejected on {dateTime(q.respondedAt)}. {q.reason && `Customer comment: ${q.reason}`}{live.quotationRequested && live.status === 'PENDING' && ' The requested quotation must be approved before confirmation.'}</Notice>}
      {st === 'SUPERSEDED' && <Notice tone="amber">Superseded because the Customer updated the booking.</Notice>}
      {st === 'EXPIRED' && <Notice tone="amber">Expired. The validity period has ended.</Notice>}
      <article className="paper"><span className="mark">DEMONSTRATION DOCUMENT</span>
        <Letterhead title="Quotation" no={q.no} meta={[`Date: ${date(q.issuedAt || q.createdAt)}`, `Valid until: ${date(q.validUntil)}`]} />
        <div className="parties"><BillTo c={c} /><TripBlock s={s} b={b} /></div>
        <FareLines lines={q.lines} totalLabel="Quoted total" />
        <small>Terms and conditions</small><p>{q.terms}</p>
      </article>
      {issue && <Confirm title={`Issue ${q.no}?`} label="Issue quotation" onClose={() => setIssue(false)} onConfirm={() => act('issueQuotation', { id }, 'Quotation issued. The Customer was notified.')}><p>The Customer will be asked to respond to {money(q.total)}. The quotation cannot be edited after issue.</p></Confirm>}
    </Page>
  );
}

function POForm({ s, preset, onClose }) {
  const { busy } = useStore();
  const eligible = s.bookings.filter((b) => !['CANCELLED', 'REJECTED'].includes(b.status) && cust(s, b).type === 'CORPORATE' && !R.poFor(s, b.id)).sort((a, b) => Number(b.poRequested) - Number(a.poRequested) || a.pickupAt - b.pickupAt);
  const f = useForm({ bookingId: eligible.some((b) => b.id === preset) ? preset : '', reference: '', date: R.dayStart(s.now), amount: '', fileName: '', remarks: '' });
  const b = booking(s, f.v.bookingId), q = b && R.approvedQuote(s, b.id);
  const save = async () => { const r = await act('recordPO', { ...f.v, date: f.v.date ? R.dayStart(f.v.date) : 0 }, 'Purchase Order recorded.'); if (f.apply(r)) onClose(); };
  return (
    <Modal wide title="Record Purchase Order received" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!b || busy} onClick={save}>Record PO</Button></>}>
      <Notice>The Corporate Customer issues the PO. Record what you received; DilaDrive does not create Purchase Orders.</Notice>
      {!eligible.length && <Notice tone="amber">No Corporate booking is waiting for a PO.</Notice>}
      <Field label="Related booking"><Select value={f.v.bookingId} onChange={f.set('bookingId')} options={[['', 'Select a Corporate booking'], ...eligible.map((x) => [x.id, `${x.ref} · ${customerName(cust(s, x))}${x.poRequested ? ' (requested)' : ''}`])]} /></Field>
      {b && <Facts items={[['Corporate Customer', customerName(cust(s, b))], ['Booking estimate', money(b.estimatedFare)], ['Approved quotation', q ? q.no : 'None']]} />}
      <div className="form-grid">
        <Field label="PO reference number" error={f.errors.reference}><input value={f.v.reference} onChange={f.set('reference')} /></Field>
        <Field label="PO date" error={f.errors.date}><input type="date" max={dateInput(s.now)} value={dateInput(f.v.date)} onChange={(e) => f.set('date')(fromDateInput(e.target.value))} /></Field>
        <Field label="PO amount (RM)" error={f.errors.amount}><input type="number" step="0.01" value={f.v.amount} onChange={f.set('amount')} /></Field>
        <Field label="Remarks" optional><input value={f.v.remarks} onChange={f.set('remarks')} /></Field>
      </div>
      {b && Number(f.v.amount) > 0 && Number(f.v.amount) !== b.estimatedFare && <Notice tone="amber">The PO amount differs from the booking estimate of {money(b.estimatedFare)}. Check before recording.</Notice>}
      <DocField label="PO document" value={f.v.fileName} onChange={f.set('fileName')} error={f.errors.fileName} sample="po-received-sample.pdf" />
    </Modal>
  );
}

function ChargesForm({ s, b, onClose }) {
  const t = R.tripFor(s, b.id), po = R.poFor(s, b.id), { busy } = useStore();
  const f = useForm(t.charges || { toll: 0, parking: 0, additionalServiceMinutes: 0 });
  const n = Object.fromEntries(['toll', 'parking', 'additionalServiceMinutes'].map((k) => [k, Math.max(0, Number(f.v[k]) || 0)]));
  const lines = R.invoiceLines(b, n), sum = R.total(lines);
  return (
    <Modal wide title={`Final charges for ${b.ref}`} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={async () => { if (f.apply(await act('confirmCharges', { bookingId: b.id, ...f.v }, 'Final charges confirmed.'))) onClose(); }}>Confirm charges</Button></>}>
      <div className="form-grid">
        <Field label="Actual toll (RM)" error={f.errors.toll}><input type="number" min="0" step="0.01" value={f.v.toll} onChange={f.set('toll')} /></Field>
        <Field label="Actual parking (RM)" error={f.errors.parking}><input type="number" min="0" step="0.01" value={f.v.parking} onChange={f.set('parking')} /></Field>
        <Field label="Additional service minutes" error={f.errors.additionalServiceMinutes} hint={`Fixed at RM ${EXTRA_RATE_PER_MINUTE.toFixed(2)} per minute`}><input type="number" min="0" step="1" value={f.v.additionalServiceMinutes} onChange={f.set('additionalServiceMinutes')} /></Field>
      </div>
      <FareLines lines={lines} totalLabel="Final fare" />
      {po && sum > po.amount && <Notice tone="amber">The final fare is {money(sum - po.amount)} above the PO amount ({money(po.amount)}).</Notice>}
    </Modal>
  );
}

function ReceiptDialog({ s, invoice, onClose }) {
  const [paid, setPaid] = useState(false);
  return (
    <Confirm title={`Generate receipt for ${invoice.no}?`} label="Generate receipt" disabled={!paid} onClose={onClose}
      onConfirm={async () => { const r = await act('generateReceipt', { invoiceId: invoice.id, paymentConfirmed: paid }, 'Receipt issued. The Customer was notified.'); if (r.ok) go(`receipt-${r.result.id}`); return r; }}>
      <Facts items={[['Customer', customerName(invoice.snapshot.customer)], ['Full payment amount', money(invoice.total)]]} />
      <label className="check"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />I confirm that full payment of {money(invoice.total)} was received outside DilaDrive.</label>
      <p className="hint">DilaDrive does not process payments. One invoice can have only one receipt.</p>
    </Confirm>
  );
}

const DOC_TABS = ['po', 'charges', 'invoices', 'receipts'];
export function Documents({ id }) {
  const s = useData();
  const [rawTab, preset] = id.split('.');
  const tab = DOC_TABS.includes(rawTab) ? rawTab : 'po';
  const [record, setRecord] = useState(!!preset), [charge, setCharge] = useState(null), [gen, setGen] = useState(null), [receipt, setReceipt] = useState(null);
  const waiting = s.bookings.filter((b) => b.status === 'COMPLETED' && !s.invoices.some((i) => i.bookingId === b.id));
  const genB = gen && booking(s, gen);
  return (
    <Page title="Business Documents" actions={tab === 'po' && <Button icon={LuPlus} onClick={() => setRecord(true)}>Record Purchase Order</Button>}>
      <Tabs value={tab} onChange={(v) => go(`documents-${v}`)} tabs={[['po', 'Purchase Orders', s.purchaseOrders.length], ['charges', 'Awaiting final charges', waiting.length], ['invoices', 'Invoices', s.invoices.length], ['receipts', 'Receipts', s.receipts.length]]} />
      {tab === 'po' && <Card flush><Table paginate rows={s.purchaseOrders} onRow={(p) => go(`po-${p.id}`)} empty={{ title: 'No Purchase Orders recorded' }} cols={[
        { h: 'PO reference', r: (p) => <Link to={`po-${p.id}`}>{p.reference}</Link> }, { h: 'Corporate Customer', r: (p) => customerName(s.customers.find((c) => c.id === p.customerId)) }, { h: 'Booking', r: (p) => booking(s, p.bookingId).ref }, { h: 'PO date', r: (p) => date(p.date) }, { h: 'Amount', num: true, r: (p) => money(p.amount) },
      ]} /></Card>}
      {tab === 'charges' && <Card flush><Table paginate rows={waiting} empty={{ title: 'No completed trips are waiting', text: 'Invoices become available after a trip is Completed.' }} cols={[
        { h: 'Booking', r: (b) => <><Link to={`trip-${b.id}`}>{b.ref}</Link><small>{customerName(cust(s, b))}</small></> }, { h: 'Completed', r: (b) => dateTime(R.tripFor(s, b.id).milestones.at(-1).at) }, { h: 'Base fare', num: true, r: (b) => money(b.estimatedFare) },
        { h: 'Charges', r: (b) => (R.tripFor(s, b.id).charges ? <Badge label="Confirmed" tone="green" /> : <Badge label="Not confirmed" tone="amber" />) },
        { h: 'Actions', r: (b) => { const done = !!R.tripFor(s, b.id).charges; return <div className="row"><Button variant={done ? 'ghost' : 'primary'} small onClick={() => setCharge(b.id)}>{done ? 'Revise charges' : 'Confirm charges'}</Button><Button small variant={done ? 'primary' : 'ghost'} disabled={!done} title={done ? undefined : 'Confirm the final charges first'} onClick={() => setGen(b.id)}>Generate invoice</Button></div>; } },
      ]} /></Card>}
      {tab === 'invoices' && <Card flush><Table paginate rows={[...s.invoices].reverse()} onRow={(i) => go(`invoice-${i.id}`)} empty={{ title: 'No invoices yet' }} cols={[
        { h: 'Invoice', r: (i) => <Link to={`invoice-${i.id}`}>{i.no}</Link> }, { h: 'Customer', r: (i) => customerName(i.snapshot.customer) }, { h: 'Booking', r: (i) => i.snapshot.booking.ref }, { h: 'Issued', r: (i) => date(i.issuedAt) }, { h: 'Total', num: true, r: (i) => money(i.total) },
        { h: 'Receipt', r: (i) => { const rc = R.receiptFor(s, i.id); return <span onClick={(e) => e.stopPropagation()}>{rc ? <Button variant="ghost" small onClick={() => go(`receipt-${rc.id}`)}>View receipt</Button> : <Button variant="ghost" small icon={LuReceipt} onClick={() => setReceipt(i.id)}>Generate receipt</Button>}</span>; } },
      ]} /></Card>}
      {tab === 'receipts' && <Card flush><Table paginate rows={[...s.receipts].reverse()} onRow={(r) => go(`receipt-${r.id}`)} empty={{ title: 'No receipts yet', text: 'Generate a receipt from an invoice after payment is received.' }} cols={[
        { h: 'Receipt', r: (r) => <Link to={`receipt-${r.id}`}>{r.no}</Link> }, { h: 'Invoice', r: (r) => s.invoices.find((i) => i.id === r.invoiceId).no }, { h: 'Customer', r: (r) => customerName(s.invoices.find((i) => i.id === r.invoiceId).snapshot.customer) }, { h: 'Issued', r: (r) => date(r.issuedAt) }, { h: 'Amount', num: true, r: (r) => money(r.amount) },
      ]} /></Card>}
      {record && <POForm s={s} preset={preset} onClose={() => { setRecord(false); if (preset) go('documents-po'); }} />}
      {charge && <ChargesForm s={s} b={booking(s, charge)} onClose={() => setCharge(null)} />}
      {genB && <Confirm title={`Generate invoice for ${genB.ref}?`} label="Generate invoice" onClose={() => setGen(null)} onConfirm={async () => { const r = await act('generateInvoice', { bookingId: gen }, 'Invoice generated. The Customer was notified.'); if (r.ok) go(`invoice-${r.result.id}`); return r; }}><FareLines lines={R.invoiceLines(genB, R.tripFor(s, gen).charges)} totalLabel="Final total" /><p>An issued invoice cannot be edited in this prototype.</p></Confirm>}
      {receipt && <ReceiptDialog s={s} invoice={s.invoices.find((i) => i.id === receipt)} onClose={() => setReceipt(null)} />}
    </Page>
  );
}

export function InvoiceDetail({ id }) {
  const s = useData();
  const [receipt, setReceipt] = useState(false);
  const i = s.invoices.find((x) => x.id === id);
  if (!i) return <NotFound what="Invoice" to="documents-invoices" />;
  const { booking: b, customer: c, driver, plate, completedAt, company } = i.snapshot, rc = R.receiptFor(s, i.id);
  return (
    <Page title={i.no} crumbs={[['Business Documents', 'documents-invoices']]} actions={<><Button variant="ghost" onClick={() => go(`booking-${i.bookingId}`)}>View booking</Button>{rc ? <Button onClick={() => go(`receipt-${rc.id}`)}>View receipt</Button> : <Button icon={LuReceipt} onClick={() => setReceipt(true)}>Generate receipt</Button>}</>}>
      <article className="paper"><span className="mark">DEMONSTRATION DOCUMENT</span>
        <Letterhead title="Invoice" no={i.no} meta={[`Issue date: ${date(i.issuedAt)}`]} />
        <div className="parties"><BillTo c={c} /><TripBlock s={s} b={b} /></div>
        <p>Driver: {driver} · Vehicle: {plate} · Completed: {dateTime(completedAt)}</p>
        <FareLines lines={i.lines} totalLabel="Final total" />
        <p className="muted">Issued by {company.name}. Payment is made outside DilaDrive.{rc ? ` Receipt ${rc.no} records full payment.` : ''}</p>
      </article>
      {receipt && <ReceiptDialog s={s} invoice={i} onClose={() => setReceipt(false)} />}
    </Page>
  );
}

export function ReceiptDetail({ id }) {
  const s = useData();
  const r = s.receipts.find((x) => x.id === id);
  if (!r) return <NotFound what="Receipt" to="documents-receipts" />;
  const i = s.invoices.find((x) => x.id === r.invoiceId);
  return (
    <Page title={r.no} crumbs={[['Business Documents', 'documents-receipts']]} actions={<Button variant="ghost" onClick={() => go(`invoice-${i.id}`)}>View invoice</Button>}>
      <article className="paper"><span className="mark">DEMONSTRATION DOCUMENT</span>
        <Letterhead title="Receipt" no={r.no} meta={[`Issue date: ${date(r.issuedAt)}`, `Invoice: ${i.no}`]} />
        <div className="parties"><BillTo c={i.snapshot.customer} /><TripBlock s={s} b={i.snapshot.booking} /></div>
        <FareLines lines={[{ label: `Full payment received for invoice ${i.no}`, amount: r.amount }]} totalLabel="Amount received" />
        <p className="muted">Issued by {s.admins.find((a) => a.id === r.issuedBy)?.name} after confirming payment received outside DilaDrive.</p>
      </article>
    </Page>
  );
}

export function PODetail({ id }) {
  const s = useData();
  const p = s.purchaseOrders.find((x) => x.id === id);
  if (!p) return <NotFound what="Purchase Order" to="documents-po" />;
  const q = s.quotations.find((x) => x.id === p.quotationId), b = booking(s, p.bookingId);
  return (
    <Page title={p.reference} crumbs={[['Business Documents', 'documents-po']]}>
      <div className="split">
        <Card title="Purchase Order received"><Facts items={[['Corporate Customer', customerName(s.customers.find((c) => c.id === p.customerId))], ['Booking', <Link to={`booking-${b.id}`}>{b.ref}</Link>], ['Quotation', q ? <Link to={`quotation-${q.id}`}>{q.no}</Link> : 'Not applicable'], ['PO date', date(p.date)], ['Amount', money(p.amount)], ['Recorded', dateTime(p.recordedAt)], ['Remarks', p.remarks]]} /></Card>
        <Card title="Uploaded document"><DocPreview kind="Purchase Order" file={p.fileName} /></Card>
      </div>
    </Page>
  );
}

export function Pricing({ id }) {
  const s = useData();
  const [edit, setEdit] = useState(id?.split('-')[0] || null);
  const [saved, setSaved] = useState(id === 'success');
  const category = s.pricing.categories.find((c) => c.id === edit);
  return <Page title="Pricing">
    <Notice tone="amber">Mock data. Configured demonstration rates apply only to simulated bookings.</Notice>
    {saved && <Notice tone="green">Category rate updated.</Notice>}
    <div className="split wide-left"><Card title="Rate per kilometre" flush><Table rows={s.pricing.categories} cols={[
      { h: 'Vehicle category', r: (c) => c.name }, { h: 'Max passengers', num: true, r: (c) => c.maxPax },
      { h: 'Status', r: (c) => <Badge label={c.rate > 0 ? 'Configured' : 'Unconfigured'} tone={c.rate > 0 ? 'green' : 'amber'} /> },
      { h: 'Mock rate per km', num: true, r: (c) => c.rate > 0 ? money(c.rate) : '\u2014' },
      { h: 'Actions', r: (c) => <Button variant="ghost" onClick={() => setEdit(c.id)}>{c.rate > 0 ? 'Edit rate' : 'Configure rate'}</Button> }
    ]} /><div className="body"><Facts cols={1} items={[["Additional service time (fixed)", money(EXTRA_RATE_PER_MINUTE) + ' per minute'], ['Final fare', 'Stored base fare plus actual toll, parking and additional service time']]} /></div></Card>
    <FareCalculator data={s} /></div>
    {category && <PriceForm category={category} initial={id?.split('-')[1]} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); setSaved(true); }} />}
  </Page>;
}
function PriceForm({ category, initial, onClose, onSaved }) {
  const { busy } = useStore();
  const [rate, setRate] = useState(initial === 'confirm' ? '2.75' : initial === 'invalid' ? '0.00' : category.rate || '');
  const [error, setError] = useState(initial === 'invalid' ? 'Enter a rate from RM 0.01 with at most two decimal places.' : '');
  const [confirm, setConfirm] = useState(initial === 'confirm');
  const review = () => {
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(String(rate)) || +rate < 0.01) {
      setError('Enter a rate from RM 0.01 with at most two decimal places.');
      return;
    }
    setConfirm(true);
  };
  if (confirm) return <Modal title="Confirm category rate" onClose={onClose} footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Back</Button><Button disabled={busy} onClick={async () => {
    const result = await act('savePricing', { rates: { [category.id]: rate } }, 'Category rate updated.');
    if (result.ok) onSaved();
    else { setError(result.error); setConfirm(false); }
  }}>Confirm update</Button></>}><Facts items={[[category.name, money(Number(rate)) + ' per km']]} /></Modal>;
  return <Modal title={category.rate > 0 ? 'Edit category rate' : 'Configure category rate'} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={review}>Review rate</Button></>}>
    <Field label={category.name + ' (RM per km)'} error={error}><input inputMode="decimal" value={rate} onChange={(e) => { setRate(e.target.value); setError(''); }} /></Field>
  </Modal>;
}

function FareCalculator({ data }) {
  const [calc, setCalc] = useState({ category: 'SEDAN', distance: 25, toll: 0, parking: 0, minutes: 0 });
  const category = R.categoryOf(data, calc.category);
  const distanceKm = Math.max(0, Number(calc.distance) || 0);
  const demo = { distanceKm, rate: category.rate, estimatedFare: R.baseFare(distanceKm, category.rate) };
  const lines = category.rate > 0 ? R.invoiceLines(demo, { toll: Math.max(0, +calc.toll), parking: Math.max(0, +calc.parking), additionalServiceMinutes: Math.max(0, Math.floor(+calc.minutes)) }) : null;
  return <Card title="Fare calculator">
    <Field label="Vehicle category"><Select value={calc.category} onChange={(category) => setCalc({ ...calc, category })} options={data.pricing.categories.map((c) => [c.id, c.name])} /></Field>
    <div className="form-grid">{[['distance', 'Distance (km)'], ['toll', 'Toll (RM)'], ['parking', 'Parking (RM)'], ['minutes', 'Additional minutes']].map(([key,label]) => <Field key={key} label={label}><input type="number" min="0" value={calc[key]} onChange={(e) => setCalc({ ...calc, [key]: e.target.value })} /></Field>)}</div>
    {lines ? <FareLines lines={lines} totalLabel="Mock fare" /> : <Notice tone="amber">Configure the category rate to calculate a mock fare.</Notice>}
  </Card>;
}
