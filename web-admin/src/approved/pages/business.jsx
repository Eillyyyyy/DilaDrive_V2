import React, { useState } from 'react';
import { LuPlus, LuReceipt } from 'react-icons/lu';
import { useData, useStore, act, download } from '../store.js';
import { go } from '../router.js';
import * as R from '../services/queries.js';
import { QUOTE_STATUS, COMPANY, EXTRA_RATE_PER_MINUTE, DAY } from '../domain/constants.js';
import { Page, Card, Table, Tabs, Search, Select, Button, Link, Badge, QuoteBadge, Facts, DocPreview, DocField, Field, Notice, Confirm, Modal, NotFound, Empty, FareLines, useForm } from '../ui/components.jsx';
import { date, dateTime, dayDate, time, dmy, clock12, money, km, customerName, route, dateInput, fromDateInput } from '../ui/format.js';

const booking = (s, id) => s.bookings.find((b) => b.id === id);
const cust = (s, b) => s.customers.find((c) => c.id === b.customerId);

export function Quotations() {
  const s = useData();
  const [tab, setTab] = useState('ALL'), [q, setQ] = useState(''), [pick, setPick] = useState(false);
  const all = s.quotations.map((x) => ({ ...x, b: booking(s, x.bookingId) }));
  const rows = all.filter((x) => (tab === 'ALL' || R.quoteState(s, x) === tab) && `${x.no} ${x.b.ref} ${x.b.legacyReference || ''} ${customerName(cust(s, x.b))}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.createdAt - a.createdAt);
  const open = s.bookings.filter((b) => R.canCreateQuote(s, b));
  const waiting = s.bookings.filter((b) => b.status === 'PENDING' && b.quotationRequested && !R.openQuote(s, b.id));
  return (
    <Page title="Quotations" actions={<Button icon={LuPlus} onClick={() => setPick(true)}>Create quotation</Button>}>
      {waiting.length > 0 && <Notice tone="amber">Requested by Customers and waiting: {waiting.map((b, i) => <React.Fragment key={b.id}>{i > 0 && ', '}<Link to={`quoteform-${b.id}`}>{b.ref}</Link></React.Fragment>)}</Notice>}
      <Tabs value={tab} onChange={setTab} tabs={[['ALL', 'All', all.length], ...Object.entries(QUOTE_STATUS).map(([k, l]) => [k, l, all.filter((x) => R.quoteState(s, x) === k).length])]} />
      <Card flush><div className="filters"><Search value={q} onChange={setQ} placeholder="Search quotation, booking or customer" /></div>
        <Table rows={rows} onRow={(x) => go(`quotation-${x.id}`)} empty={{ title: 'No quotations here' }} cols={[
          { h: 'Quotation', r: (x) => <><Link to={`quotation-${x.id}`}>{x.no}</Link><small>{customerName(cust(s, x.b))}</small></> }, { h: 'Booking', r: (x) => x.b.ref }, { h: 'Total', num: true, r: (x) => money(x.total) }, { h: 'Valid until', r: (x) => date(x.validUntil) },
          { h: 'Customer response', r: (x) => (x.respondedAt ? `${x.status === 'REJECTED' ? 'Rejected' : 'Approved'} ${date(x.respondedAt)}` : R.quoteState(s, x) === 'ISSUED' ? 'Awaiting response' : '—') }, { h: 'Status', r: (x) => <QuoteBadge s={s} q={x} /> },
        ]} /></Card>
      {pick && <Modal title="Create quotation for a booking" onClose={() => setPick(false)}>{open.length ? <div className="stack">{open.map((b) => <button key={b.id} className="doc" onClick={() => go(`quoteform-${b.id}`)}><span><strong>{b.ref} · {customerName(cust(s, b))}</strong>{route(b)}, {dateTime(b.pickupAt)}</span>{b.quotationRequested && <Badge label="Requested" tone="amber" />}</button>)}</div> : <Empty title="No eligible bookings" text="A Pending booking needs to be free of an existing draft or approved quotation." />}</Modal>}
    </Page>
  );
}

export function QuoteForm({ id }) {
  const s = useData();
  const q = s.quotations.find((x) => x.id === id), b = booking(s, q ? q.bookingId : id);
  if (!b) return <NotFound what="Booking" to="quotations" />;
  const existing = q || R.openQuote(s, b.id);
  if ((q && q.status !== 'DRAFT') || (!q && !R.canCreateQuote(s, b)) || b.status !== 'PENDING') return <Page title="Quotation is locked" crumbs={[['Quotations', 'quotations']]}><Card><Empty title="This quotation cannot be edited" text="Only Draft quotations for Pending bookings can be changed." action={<Button onClick={() => go(existing ? `quotation-${existing.id}` : 'quotations')}>View quotation</Button>} /></Card></Page>;
  return <QuoteFormBody key={id} s={s} b={b} q={q} />;
}
function QuoteFormBody({ s, b, q }) {
  const { busy } = useStore();
  const f = useForm({ validUntil: q ? q.validUntil : 0, terms: q?.terms || `Fare is based on the stated route. Actual toll, parking and additional service minutes (RM ${EXTRA_RATE_PER_MINUTE.toFixed(2)} per minute) are charged on the invoice.` });
  const lines = [{ label: `Base fare (${km(b.distanceKm)} × RM ${b.rate.toFixed(2)})`, amount: b.estimatedFare }];
  const save = async () => { const r = await act('saveQuotation', { id: q?.id, bookingId: b.id, ...f.v }, 'Draft quotation saved.'); if (f.apply(r)) go(`quotation-${r.result.id}`); };
  return (
    <Page title={q ? `Edit ${q.no}` : 'Create quotation'} crumbs={[['Quotations', 'quotations']]}>
      <div className="split wide-left">
        <div>
          <Card title="Booking"><Facts items={[['Reference', b.ref], ['Customer', customerName(cust(s, b))], ['Service date', dateTime(b.pickupAt)], ['Category', R.categoryOf(s, b.category).name], ['Route', route(b)]]} /></Card>
          <Card title="Validity and terms"><Field label="Valid until" error={f.errors.validUntil}><input type="datetime-local" value={f.v.validUntil ? new Date(f.v.validUntil + 28800000).toISOString().slice(0,16) : ""} onChange={(e) => f.set("validUntil")(e.target.value ? Date.parse(e.target.value + "+08:00") : 0)} /></Field><Field label="Terms and conditions" error={f.errors.terms}><textarea rows={4} value={f.v.terms} onChange={f.set('terms')} /></Field></Card>
        </div>
        <div className="sticky"><Card title="Quotation amount"><FareLines lines={lines} /><p className="hint">Equals the booking's stored estimated fare. Surcharges cannot be added.</p><Button className="block" disabled={busy} onClick={save}>Save draft</Button><Button className="block" variant="ghost" onClick={() => go(`booking-${b.id}`)}>Cancel</Button></Card></div>
      </div>
    </Page>
  );
}

const num = (n) => Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const stopsOf = (b) => [R.placeById(b.pickupId).name, R.placeById(b.dropoffId).name];
/* Paper layouts copy the company's real quotation, invoice and official receipt. */
const Letter = ({ c = COMPANY, contact }) => <><div className="dp-hd"><h2 className="dp-co">{c.docName}</h2><small>({c.regNo})</small></div>{contact}</>;
const AddressBlock = () => <div className="dp-addr"><span>{COMPANY.address}</span><span>Phone: {COMPANY.phone}</span></div>;
const BillTo = ({ c, label = 'Bill To:' }) => { const co = c.company; return <div className="dp-bill"><strong>{label}</strong><span>{co ? co.name : customerName(c)}</span>{co && <span>{co.address}</span>}{co && <span className="dp-gap">Supplier no: {co.regNo}</span>}{co && <span className="dp-gap">Attention: {co.contact}</span>}{!co && <span>{c.phone}</span>}</div>; };
function DescTable({ s, b, c, driverLine, lines, head = 'Description' }) {
  const [from, to] = stopsOf(b), [first, ...rest] = lines, extras = rest.filter((l) => l.amount);
  return (
    <table className="dp-table"><thead><tr><th>{head}</th><th className="num">Amount</th></tr></thead><tbody>
      <tr className="dp-gapRow"><td /><td /></tr>
      <tr><td><u>{dayDate(b.pickupAt)}</u></td><td /></tr>
      <tr><td><b>{c.company ? c.company.contact : customerName(c)}</b></td><td /></tr>
      <tr><td>{clock12(b.pickupAt)}: From {from} to {to}{driverLine && <small className="dp-sub">{driverLine}</small>}</td><td className="num">{num(first.amount)}</td></tr>
      {extras.map((l, i) => <tr key={i}><td>{l.label}</td><td className="num">{num(l.amount)}</td></tr>)}
      <tr className="dp-gapRow"><td /><td /></tr>
    </tbody></table>
  );
}
function QuotationPaper({ s, q, c, b }) {
  const [from, to] = stopsOf(b), co = c.company, addr = COMPANY.address.split(', ');
  return (
    <article className="paper dp q"><span className="mark">DOCUMENT PREVIEW</span>
      <header className="dp-head"><div className="dp-stack"><h2 className="dp-co">FADILAH<br />TRANSPORTION</h2><small>({COMPANY.regNo})</small></div><span className="dp-title">Quotation</span></header>
      <div className="dp-row"><div className="dp-addr"><span>{addr.slice(0, 3).join(', ')}</span><span>{addr.slice(3).join(', ')}</span><span>Phone: {COMPANY.phone}</span></div>
        <dl className="dp-qmeta"><dt>DATE</dt><dd>{dmy(q.issuedAt || q.createdAt)}</dd><dt>Quotation</dt><dd>{q.no}</dd><dt className="it">Prepared by:</dt><dd className="pb">{COMPANY.preparedBy}</dd></dl></div>
      <div className="dp-bill"><strong>Bill To:</strong><span className="dp-gap">{co ? co.name : customerName(c)}</span>{co && <span>{co.address}</span>}{co && <span className="dp-gap">Supplier no: {co.regNo}</span>}<span className="dp-gap">Attention: {co ? co.contact : customerName(c)}</span></div>
      <div className="dp-notes flat"><strong>Comments or special instructions:</strong><ol><li>{from}</li><li>{to}</li></ol></div>
      <DescTable s={s} b={b} c={c} lines={q.lines} />
      <div className="dp-total"><span>QUOTED TOTAL</span><strong><i>RM</i>{num(R.total(q.lines))}</strong></div>
      <footer className="dp-foot"><p>Valid until {dmy(q.validUntil)}.</p><strong>Terms and conditions</strong><p>{q.terms}</p></footer>
    </article>
  );
}
function InvoicePaper({ s, i, c, b, driver, plate, completedAt, rc, company }) {
  return (
    <article className="paper dp"><span className="mark">DOCUMENT PREVIEW</span>
      <header className="dp-head one"><div><Letter />
        <div className="dp-addr"><span>{COMPANY.address}</span><span>Contact: {COMPANY.phone}</span><span>Email: <a>{COMPANY.email}</a></span></div></div></header>
      <h1 className="dp-big">INVOICE</h1>
      <div className="dp-row"><div className="dp-bill"><span><b>To</b> : {c.company ? c.company.name : customerName(c)}</span>{c.company && <span className="dp-ind">{c.company.address}</span>}{c.company && <span className="dp-ind dp-gap">Supplier No: {c.company.regNo}</span>}<span className="dp-gap"><b>Attn</b>: {c.company ? c.company.contact : customerName(c)}</span></div>
        <dl className="dp-meta cols"><dt>Invoice. No</dt><dd>: {i.no}</dd><dt>Date</dt><dd>: {dmy(i.issuedAt)}</dd></dl></div>
      <DescTable s={s} b={b} c={c} driverLine={`Driver ${driver} · Vehicle ${plate} · Completed ${dateTime(completedAt)}`} lines={i.lines} head="DETAILS" />
      <div className="dp-rm"><span>RM</span><strong>{num(R.total(i.lines))}</strong></div>
      <div className="dp-totalword">TOTAL</div>
      <footer className="dp-foot plain"><p>Payment transfer to <strong>{company.bank || COMPANY.bank}</strong></p><p>For any inquiries, contact {COMPANY.phone} or email {COMPANY.email}</p><p className="dp-thanks">THANK YOU FOR YOUR BUSINESS</p><p className="muted">Payment is made outside DilaDrive.{rc ? ` Receipt ${rc.no} records full payment.` : ''}</p></footer>
    </article>
  );
}
const Box = ({ on, children }) => <span className="dp-box"><i>{on ? '✓' : ''}</i>{children}</span>;
function ReceiptPaper({ s, r, i }) {
  const b = i.snapshot.booking, [from, to] = stopsOf(b), drv = s.drivers.find((d) => d.name === i.snapshot.driver), van = ['VAN10', 'VAN14', 'VAN18'].includes(b.category), m = r.paymentMethod || 'ONLINE';
  return (
    <article className="paper dp rc"><span className="mark">DOCUMENT PREVIEW</span>
      <header className="dp-head"><div><Letter /><div className="dp-addr"><span>{COMPANY.address}</span></div></div><span className="dp-no">No. {r.no}</span></header>
      <div className="dp-band">LIMO &amp; TAXI SERVICE OFFICIAL RECEIPT<span>DATE: {dmy(r.issuedAt)}</span></div>
      <dl className="dp-fields"><dt>From</dt><dd>{from}</dd><dt>To</dt><dd>{to}</dd><dt>Being payment of</dt><dd>Transport service, invoice {i.no} · {clock12(b.pickupAt)}, {dayDate(b.pickupAt)}</dd></dl>
      <div className="dp-checks"><Box on>1 WAY</Box><Box>2 WAY</Box><Box>LIMO</Box><Box on={!van}>TAXI</Box><Box on={van}>VAN</Box><span className="dp-amt">RM <b>{num(r.amount)}</b></span></div>
      <div className="dp-checks"><Box on={m === 'CASH'}>CASH</Box><Box on={m === 'ONLINE'}>ONLINE</Box><Box on={m === 'CREDIT_CARD'}>CREDIT CARD</Box></div>
      <footer className="dp-foot plain"><p>For Future Booking Please Call H/P Number Below (In-Call 2 Hours Before Booking)</p><p className="dp-sign"><span><b>DRIVER NAME &amp; ID :</b> {i.snapshot.driver}{drv ? ` (${drv.phone})` : ''}</span><span>Issue By: {s.admins.find((a) => a.id === r.issuedBy)?.name}</span></p></footer>
    </article>
  );
}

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
      {['ISSUED', 'REJECTED', 'EXPIRED', 'SUPERSEDED'].includes(st) && R.canCreateQuote(s, live) && <Button onClick={() => go(`quoteform-${live.id}`)}>Create new quotation</Button>}
    </>}>
      {st === 'ISSUED' && <Notice>Awaiting the Customer's response. Issued quotations are locked.</Notice>}
      {st === 'APPROVED' && <Notice tone="green">Approved by the Customer on {dateTime(q.respondedAt)}.</Notice>}
      {st === 'REJECTED' && <Notice tone="red">Rejected on {dateTime(q.respondedAt)}. {q.reason && `Customer comment: ${q.reason}`}{live.quotationRequested && live.status === 'PENDING' && ' The requested quotation must be approved before confirmation.'}</Notice>}
      {st === 'SUPERSEDED' && <Notice tone="amber">Superseded because the Customer updated the booking.</Notice>}
      {st === 'EXPIRED' && <Notice tone="amber">Expired. The validity period has ended.</Notice>}
      {q.status !== "DRAFT" && <Button variant="ghost" onClick={() => download("/business-documents/QUOTATION/" + q.id + "/pdf", q.no + ".pdf")}>Download PDF</Button>}
      <QuotationPaper s={s} q={q} c={c} b={b} />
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
      <DocField label="PO document" value={f.v.fileName} onChange={f.set('fileName')} error={f.errors.fileName} accept="application/pdf,.pdf" />
    </Modal>
  );
}

function ChargesForm({ s, b, onClose }) {
  const t = R.tripFor(s, b.id), po = R.poFor(s, b.id), { busy } = useStore();
  const f = useForm(t.charges || { toll: 0, parking: 0, additionalServiceMinutes: 0 });
  const [review, setReview] = useState(null);
  const n = Object.fromEntries(['toll', 'parking', 'additionalServiceMinutes'].map((k) => [k, Math.max(0, Number(f.v[k]) || 0)]));
  const lines = R.invoiceLines(b, review ? { toll: review.tollFee, parking: review.parkingFee, additionalServiceMinutes: review.extraMinutes, base: review.baseFare, extraCharge: review.extraCharge } : n), sum = R.total(lines);
  return (
    <Modal wide title={`Final charges for ${b.ref}`} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={async () => { if (!review) { const result = await act('previewCharges', { bookingId: b.id, ...f.v }); if (f.apply(result)) setReview(result.result); } else if (f.apply(await act('confirmCharges', { bookingId: b.id, ...f.v }, 'Final charges confirmed.'))) onClose(); }}>{review ? 'Confirm charges' : 'Preview charges'}</Button></>}>
      <div className="form-grid">
        <Field label="Actual toll (RM)" error={f.errors.toll}><input type="number" min="0" step="0.01" value={f.v.toll} onChange={e => { setReview(null); f.set('toll')(e); }} /></Field>
        <Field label="Actual parking (RM)" error={f.errors.parking}><input type="number" min="0" step="0.01" value={f.v.parking} onChange={e => { setReview(null); f.set('parking')(e); }} /></Field>
        <Field label="Additional service minutes" error={f.errors.additionalServiceMinutes} hint={`Fixed at RM ${EXTRA_RATE_PER_MINUTE.toFixed(2)} per minute`}><input type="number" min="0" step="1" value={f.v.additionalServiceMinutes} onChange={e => { setReview(null); f.set('additionalServiceMinutes')(e); }} /></Field>
      </div>
      <FareLines lines={lines} totalLabel="Final fare" />
      {po && sum > po.amount && <Notice tone="amber">The final fare is {money(sum - po.amount)} above the PO amount ({money(po.amount)}).</Notice>}
    </Modal>
  );
}

function ReceiptDialog({ s, invoice, onClose }) {
  const [paid, setPaid] = useState(false), [method, setMethod] = useState('ONLINE');
  const [paymentDate, setPaymentDate] = useState(''), [paymentReference, setPaymentReference] = useState('');
  return (
    <Confirm title={`Generate receipt for ${invoice.no}?`} label="Generate receipt" disabled={!paid || !paymentDate} onClose={onClose}
      onConfirm={async () => { const r = await act('generateReceipt', { invoiceId: invoice.id, paymentConfirmed: paid, paymentMethod: method, amountReceived: invoice.total, paymentDate, paymentReference }, 'Receipt issued. The Customer was notified.'); if (r.ok) go(`receipt-${r.result.id}`); return r; }}>
      <Facts items={[['Customer', customerName(invoice.snapshot.customer)], ['Full payment amount', money(invoice.total)]]} />
      <Field label="Payment method"><Select value={method} onChange={setMethod} label="Payment method" options={[['CASH', 'Cash'], ['ONLINE', 'Online'], ['CREDIT_CARD', 'Credit card']]} /></Field>
      <Field label="Payment date and time (MYT)"><input type="datetime-local" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} /></Field>
      <Field label="Payment reference" optional><input value={paymentReference} onChange={e => setPaymentReference(e.target.value)} /></Field>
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
      {tab === 'po' && <Card flush><Table rows={s.purchaseOrders} onRow={(p) => go(`po-${p.id}`)} empty={{ title: 'No Purchase Orders recorded' }} cols={[
        { h: 'PO reference', r: (p) => <Link to={`po-${p.id}`}>{p.reference}</Link> }, { h: 'Corporate Customer', r: (p) => customerName(s.customers.find((c) => c.id === p.customerId)) }, { h: 'Booking', r: (p) => booking(s, p.bookingId).ref }, { h: 'PO date', r: (p) => date(p.date) }, { h: 'Amount', num: true, r: (p) => money(p.amount) },
      ]} /></Card>}
      {tab === 'charges' && <Card flush><Table rows={waiting} empty={{ title: 'No completed trips are waiting', text: 'Invoices become available after a trip is Completed.' }} cols={[
        { h: 'Booking', r: (b) => <><Link to={`trip-${b.id}`}>{b.ref}</Link><small>{customerName(cust(s, b))}</small></> }, { h: 'Completed', r: (b) => dateTime(R.tripFor(s, b.id).milestones.at(-1).at) }, { h: 'Base fare', num: true, r: (b) => money(b.estimatedFare) },
        { h: 'Charges', r: (b) => (R.tripFor(s, b.id).charges ? <Badge label="Confirmed" tone="green" /> : <Badge label="Not confirmed" tone="amber" />) },
        { h: 'Actions', r: (b) => { const done = !!R.tripFor(s, b.id).charges; return <div className="row"><Button variant={done ? 'ghost' : 'primary'} small onClick={() => setCharge(b.id)}>{done ? 'Revise charges' : 'Confirm charges'}</Button><Button small variant={done ? 'primary' : 'ghost'} disabled={!done} title={done ? undefined : 'Confirm the final charges first'} onClick={() => setGen(b.id)}>Generate invoice</Button></div>; } },
      ]} /></Card>}
      {tab === 'invoices' && <Card flush><Table rows={[...s.invoices].reverse()} onRow={(i) => go(`invoice-${i.id}`)} empty={{ title: 'No invoices yet' }} cols={[
        { h: 'Invoice', r: (i) => <Link to={`invoice-${i.id}`}>{i.no}</Link> }, { h: 'Customer', r: (i) => customerName(i.snapshot.customer) }, { h: 'Booking', r: (i) => i.bookingReference }, { h: 'Issued', r: (i) => date(i.issuedAt) }, { h: 'Total', num: true, r: (i) => money(i.total) },
        { h: 'Receipt', r: (i) => { const rc = R.receiptFor(s, i.id); return <span onClick={(e) => e.stopPropagation()}>{rc ? <Button variant="ghost" small onClick={() => go(`receipt-${rc.id}`)}>View receipt</Button> : <Button variant="ghost" small icon={LuReceipt} onClick={() => setReceipt(i.id)}>Generate receipt</Button>}</span>; } },
      ]} /></Card>}
      {tab === 'receipts' && <Card flush><Table rows={[...s.receipts].reverse()} onRow={(r) => go(`receipt-${r.id}`)} empty={{ title: 'No receipts yet', text: 'Generate a receipt from an invoice after payment is received.' }} cols={[
        { h: 'Receipt', r: (r) => <Link to={`receipt-${r.id}`}>{r.no}</Link> }, { h: 'Invoice', r: (r) => s.invoices.find((i) => i.id === r.invoiceId).no }, { h: 'Customer', r: (r) => customerName(s.invoices.find((i) => i.id === r.invoiceId).snapshot.customer) }, { h: 'Issued', r: (r) => date(r.issuedAt) }, { h: 'Amount', num: true, r: (r) => money(r.amount) },
      ]} /></Card>}
      {record && <POForm s={s} preset={preset} onClose={() => { setRecord(false); if (preset) go('documents-po'); }} />}
      {charge && <ChargesForm s={s} b={booking(s, charge)} onClose={() => setCharge(null)} />}
      {genB && <Confirm title={`Generate invoice for ${genB.ref}?`} label="Generate invoice" onClose={() => setGen(null)} onConfirm={async () => { const r = await act('generateInvoice', { bookingId: gen }, 'Invoice generated. The Customer was notified.'); if (r.ok) go(`invoice-${r.result.id}`); return r; }}><FareLines lines={R.invoiceLines(genB, R.tripFor(s, gen).charges)} totalLabel="Final total" /><p>An issued invoice cannot be edited.</p></Confirm>}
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
      <Button variant="ghost" onClick={() => download("/business-documents/INVOICE/" + i.id + "/pdf", i.no + ".pdf")}>Download PDF</Button>
      <InvoicePaper s={s} i={i} c={c} b={b} driver={driver} plate={plate} completedAt={completedAt} rc={rc} company={company} />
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
      <Button variant="ghost" onClick={() => download("/business-documents/RECEIPT/" + r.id + "/pdf", r.no + ".pdf")}>Download PDF</Button>
      <ReceiptPaper s={s} r={r} i={i} />
    </Page>
  );
}

export function PODetail({ id }) {
  const s = useData();
  const p = s.purchaseOrders.find((x) => x.id === id);
  if (!p) return <NotFound what="Purchase Order" to="documents-po" />;
  const q = s.quotations.find((x) => x.id === p.quotationId), b = booking(s, p.bookingId), cu = s.customers.find((c) => c.id === p.customerId);
  return (
    <Page title={p.reference} crumbs={[['Business Documents', 'documents-po']]}>
      <Card title="Purchase Order received"><Facts items={[['Corporate Customer', customerName(s.customers.find((c) => c.id === p.customerId))], ['Booking', <Link to={`booking-${b.id}`}>{b.ref}</Link>], ['Quotation', q ? <Link to={`quotation-${q.id}`}>{q.no}</Link> : 'Not applicable'], ['PO date', date(p.date)], ['Amount', money(p.amount)], ['Recorded', dateTime(p.recordedAt)], ['Remarks', p.remarks]]} /></Card>
      <article className="paper dp po"><DocPreview kind="Purchase Order" file={p.fileName} /></article>
    </Page>
  );
}

export function Pricing() {
  const s = useData(), [edit, setEdit] = useState(false);
  const [calc, setCalc] = useState({ category: 'SEDAN', distance: 25, toll: 0, parking: 0, minutes: 0 });
  const set = (k) => (e) => setCalc({ ...calc, [k]: e.target.value });
  const cat = R.categoryOf(s, calc.category) || s.pricing.categories[0] || {}, dist = Math.max(0, Number(calc.distance) || 0);
  const demo = { distanceKm: dist, rate: cat.rate, estimatedFare: R.baseFare(dist, cat.rate) };
  const lines = R.invoiceLines(demo, { toll: Math.max(0, +calc.toll), parking: Math.max(0, +calc.parking), additionalServiceMinutes: Math.max(0, Math.floor(+calc.minutes)) });
  return (
    <Page title="Pricing" actions={<Button onClick={() => setEdit(true)}>Edit rates</Button>}>
      <div className="split wide-left">
        <div>
          <Card title="Rate per kilometre" flush><Table rows={s.pricing.categories} cols={[{ h: 'Vehicle category', r: (c) => c.name }, { h: 'Max passengers', num: true, r: (c) => c.maxPax }, { h: 'Rate per km', num: true, r: (c) => money(c.rate) }, { h: 'Example 50 km', num: true, r: (c) => c.rate == null ? "—" : money(R.baseFare(50, c.rate)) }]} />
            <div className="body"><Facts cols={1} items={[['Additional service time (fixed)', `${money(EXTRA_RATE_PER_MINUTE * 60)} per hour, ${money(EXTRA_RATE_PER_MINUTE)} per minute`], ['Final fare', 'Stored booking base fare + actual toll + actual parking + additional service minutes × RM 1.00']]} /></div></Card>
          <Card title="Rate history">{s.pricing.history.length ? <ul className="history">{s.pricing.history.map((h, i) => <li key={i}>{h.changes.map((c) => <span key={c.label}>{c.label}: {money(c.from)} → {money(c.to)}</span>)}<small>{dateTime(h.at)} by {s.admins.find((a) => a.id === h.by)?.name}</small></li>)}</ul> : <Empty title="Rate history unavailable" />}</Card>
        </div>
        <Card title="Fare calculator">
          <Field label="Vehicle category"><Select value={calc.category} onChange={(v) => setCalc({ ...calc, category: v })} options={s.pricing.categories.map((c) => [c.id, c.name])} /></Field>
          <div className="form-grid">{[['distance', 'Distance (km)'], ['toll', 'Toll (RM)'], ['parking', 'Parking (RM)'], ['minutes', 'Additional minutes']].map(([k, l]) => <Field key={k} label={l}><input type="number" min="0" value={calc[k]} onChange={set(k)} /></Field>)}</div>
          <FareLines lines={lines} totalLabel="Example fare" />
        </Card>
      </div>
      {edit && <PriceForm s={s} onClose={() => setEdit(false)} />}
    </Page>
  );
}
function PriceForm({ s, onClose }) {
  const { busy } = useStore();
  const f = useForm({ category: s.pricing.categories[0]?.id, rate: s.pricing.categories[0]?.rate ?? '' });
  const changeCategory = id => { f.set('category')(id); f.set('rate')(R.categoryOf(s,id)?.rate ?? ''); };
  return (
    <Modal title="Edit rates" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy || !f.v.category} onClick={async () => { if (f.apply(await act('savePricing', f.v, 'Rate updated. Stored fares are unchanged.'))) onClose(); }}>Save new rate</Button></>}>
      <Field label="Vehicle category"><Select value={f.v.category} onChange={changeCategory} options={s.pricing.categories.map(c => [c.id,c.name])} /></Field>
      <Field label="Rate per kilometre (RM)"><input type="number" step="0.01" min="0" value={f.v.rate} onChange={f.set('rate')} /></Field>
    </Modal>
  );
}
