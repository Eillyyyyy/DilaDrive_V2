import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { ActionModal, Facts, ManagementList, multipart, useListing } from '../components/Management';
import { Button, Card, Empty, Feedback, Input, Modal, Pagination, Select, StatusBadge } from '../components/ui';
import { Resource, money } from '../components/Operations';
import { DocumentCustomer, PdfPreview, documentNames, documentPath, documentRoute, documentTypes, documentsEndpoint, localInstant, matchesAmount, workflowRoute } from '../components/DocumentSupport';
import { useResource } from '../hooks/useResource';
import { dateTime, malaysiaDate } from '../utils/format';

const plural = { QUOTATION:'Quotations', PURCHASE_ORDER:'Purchase Orders', INVOICE:'Invoices', RECEIPT:'Receipts' };
const action = { QUOTATION:'Create Quotation', PURCHASE_ORDER:'Record Purchase Order', INVOICE:'Generate Invoice', RECEIPT:'Generate Receipt' };
const quoteCanDraft = (quotes) => !['DRAFT','APPROVED'].includes(quotes[0]?.status);
const approvedQuote = (quotes) => quotes.find((item) => item.status === 'APPROVED');

export function Documents({ type='QUOTATION', id, initialSource, create, quotations, navigate, feedback }) {
  const tab = quotations ? 'QUOTATION' : type;
  const baseRoute = quotations ? '#quotations' : documentRoute(tab);
  const list = useListing();
  const [range, setRange] = useState({});
  const [status, setStatus] = useState('');
  const resource = useResource(documentsEndpoint, { type:tab, reference:list.query, ...range, page:list.page, size:list.size });
  const filtered = tab === 'QUOTATION' && status && resource.data ? {
    ...resource, data: { ...resource.data, items:resource.data.items.filter((row) => row.status === status) },
  } : resource;
  const name = plural[tab];
  function saved(doc, message) { resource.reload(); feedback(message); navigate(documentRoute(tab,doc.id)); }
  return <>
    {!quotations && <nav className="row finance-tabs" aria-label="Document type">{documentTypes.map((t) =>
      <a className={'btn ' + (t === tab ? 'primary' : 'ghost')} aria-current={t === tab ? 'page' : undefined} key={t} href={documentRoute(t)}>{plural[t]}</a>)}</nav>}
    <ManagementList title={name} listing={list} searchLabel="Search booking reference" resource={filtered}
      action={<a className="btn primary" href={workflowRoute(tab)}>{action[tab]}</a>} empty={status ? 'No matching status on this page' : 'No ' + name.toLowerCase() + ' found'}
      filters={<>
        <label className="field">From date<input type="date" value={range.from || ''} max={range.to} onChange={(e) => {setRange({...range,from:e.target.value});list.setPage(0);}} /></label>
        <label className="field">To date<input type="date" value={range.to || ''} min={range.from} onChange={(e) => {setRange({...range,to:e.target.value});list.setPage(0);}} /></label>
        {tab === 'QUOTATION' && <Select label="Status on this page" value={status} onChange={(e) => setStatus(e.target.value)}
          options={[[ '', 'All statuses'], ...['DRAFT','ISSUED','APPROVED','REJECTED','EXPIRED','SUPERSEDED'].map((s) => [s,s[0]+s.slice(1).toLowerCase()])]} />}
        <Button variant="ghost" onClick={() => {setRange({});setStatus('');list.reset();}}>Reset filters</Button>
      </>}
      columns={[
        { label:'Reference', render:(row) => <strong>{row.reference}</strong> },
        { label:'Booking', render:(row) => <a className="link" href={'#bookings/'+row.bookingId}>{row.bookingReference}</a> },
        { label:'Customer', render:(row) => <DocumentCustomer bookingId={row.bookingId} /> },
        { label:'Amount', render:(row) => money(row.amount) },
        { label:tab === 'PURCHASE_ORDER' ? 'Recorded date' : 'Issue date', render:(row) => dateTime(row.documentAt) },
        ...(tab === 'QUOTATION' ? [{label:'Status',render:(row) => <StatusBadge value={row.status} />},
          {label:'Validity and revision', render:(row) => <DocumentExtra type={tab} id={row.id} />}] : []),
        ...(tab === 'RECEIPT' ? [{label:'Invoice and payment',render:(row) => <DocumentExtra type={tab} id={row.id} />}] : []),
        { label:'Actions', render:(row) => <a className="link" aria-label={'View ' + row.reference} href={documentRoute(tab,row.id)}>View</a> },
      ]} />
    {create && <DocumentWorkflow key={tab + ':new:' + initialSource} type={tab} initialSource={initialSource}
      onClose={() => navigate(baseRoute)} onSaved={saved} />}
    {id && <DocumentDetails key={tab+id} id={id} type={tab} onClose={() => navigate(baseRoute)}
      onSaved={(message) => {resource.reload();feedback(message);}} />}
  </>;
}

function DocumentExtra({ type, id }) {
  const item = useResource(documentPath(type,id));
  return item.error ? <small>Unavailable</small> : item.loading ? <small>Loading…</small> :
    type === 'QUOTATION' ? <><small>{dateTime(item.data.document.validUntil)}</small><small>Revision {item.data.document.revision}</small></> :
      <><InvoiceNumber id={item.data.document.invoiceId}/><small>{item.data.document.paymentMethod} · {dateTime(item.data.document.paymentDate)}</small></>;
}

function InvoiceNumber({ id }) {
  const invoice = useResource(documentPath('INVOICE',id));
  return invoice.data ? <a className="link" href={documentRoute('INVOICE',id)}>{invoice.data.document.number}</a> : <small>{invoice.error ? 'Invoice unavailable' : 'Loading invoice…'}</small>;
}

function DocumentDetails({ id, type, onClose, onSaved }) {
  const { api } = useSession();
  const detail = useResource(documentPath(type,id));
  const [mode, setMode] = useState('');
  const d = detail.data?.document;
  const close = () => setMode('');
  if (mode === 'pdf') return <PdfPreview type={type} id={id} onClose={close} />;
  if (mode === 'edit') return <QuotationDraft bookingId={d.bookingId} draft={d} onClose={close}
    onSaved={() => {detail.reload(); onSaved('Draft updated.'); close();}} />;
  if (mode === 'issue') return <ActionModal title="Confirm Quotation Issuance" label="Issue Quotation" onClose={close}
    onSubmit={() => api('/quotations/' + id + '/issue',{method:'POST'})}
    onSuccess={(issued) => {detail.reload(); onSaved(issued.number + ' issued.'); close();}}>
    <div className="full"><Facts items={[[ 'Quotation',d.number],['Stored amount',money(d.amount)],['Valid until (MYT)',dateTime(d.validUntil)],['Terms',d.terms]]}/></div>
    <p className="full">Issuance sends a notification through the backend. Customer response is recorded separately.</p>
  </ActionModal>;
  return <Modal wide title={documentNames[type] + ' details'} onClose={onClose}
    footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
    <Resource resource={detail}>{({ document }) => <DocumentFacts type={type} d={document} setMode={setMode} />}</Resource>
  </Modal>;
}
function DocumentFacts({ type, d, setMode }) {
  const booking = useResource('/bookings/' + d.bookingId);
  const issued = type !== 'QUOTATION' || (d.status !== 'DRAFT' && Boolean(d.issuedAt));
  const canEdit = type === 'QUOTATION' && d.status === 'DRAFT' && booking.data?.status === 'PENDING';
  const draftValid = Date.parse(d.validUntil) > Date.now();
  return <>
    <Card title={d.number || d.reference} action={d.status && <StatusBadge value={d.status} />}>
      <Facts items={[
        ['Amount',money(d.amount ?? d.amountReceived)], ['Issued / recorded',dateTime(d.issuedAt || d.recordedAt)],
        ...(type === 'QUOTATION' ? [['Validity',dateTime(d.validUntil)],['Revision',d.revision],['Terms',d.terms],['Rejected reason',d.rejectionReason]] : []),
        ...(type === 'PURCHASE_ORDER' ? [['PO date',d.date],['Remarks',d.remarks]] : []),
        ...(type === 'RECEIPT' ? [['Payment method',d.paymentMethod],['Payment date',dateTime(d.paymentDate)],['Payment reference',d.paymentReference],['Remarks',d.remarks]] : []),
        ...(type === 'INVOICE' && d.snapshot ? chargeItems(d.snapshot) : []),
      ]} />
    </Card>
    <Card title="Customer and booking">
      <DocumentCustomer bookingId={d.bookingId} snapshot={d.snapshot} />
      <Resource resource={booking}>{(b) => <a className="link" href={'#bookings/' + b.id}>{b.reference}</a>}</Resource>
      {type === 'RECEIPT' && <InvoiceNumber id={d.invoiceId} />}
      {type === 'PURCHASE_ORDER' && d.quotationId && <a className="link" href={documentRoute('QUOTATION',d.quotationId)}>View related quotation</a>}
    </Card>
    {type === 'QUOTATION' && <QuotationHistory bookingId={d.bookingId} />}
    <div className="row">
      {issued && <Button variant="ghost" onClick={() => setMode('pdf')}>Preview or Download PDF</Button>}
      {canEdit && <><Button variant="ghost" onClick={() => setMode('edit')}>Edit Draft</Button>
        <Button disabled={!draftValid} onClick={() => setMode('issue')}>Review and Issue</Button>
        {!draftValid && <small>Update the elapsed validity before issuing.</small>}</>}
      {type === 'INVOICE' && booking.data && <ReceiptShortcut invoiceId={d.id} booking={booking.data} />}
    </div>
  </>;
}

function QuotationHistory({ bookingId }) {
  const quotes = useResource('/quotations', { bookingId });
  return <Card title="Quotation history"><Resource resource={quotes}>{(items) => <ul className="finance-records">
    {items.map((q) => <li key={q.id}><a className="link" href={documentRoute('QUOTATION',q.id)}>{q.number}</a> · Revision {q.revision} · <StatusBadge value={q.status} /></li>)}
  </ul>}</Resource></Card>;
}
function ReceiptShortcut({ booking, invoiceId }) {
  const receipts = useResource(documentsEndpoint, { type:'RECEIPT',reference:booking.reference }, { all:true });
  return <Resource resource={receipts}>{(rows) => {
    const receipt = rows.find((row) => row.bookingId === booking.id);
    return receipt ? <a className="link" href={documentRoute('RECEIPT',receipt.id)}>View Receipt</a> :
      <a className="btn primary" href={workflowRoute('RECEIPT',invoiceId)}>Generate Receipt</a>;
  }}</Resource>;
}

function DocumentWorkflow({ type, initialSource, onClose, onSaved }) {
  const [source, setSource] = useState(initialSource);
  const done = (doc) => onSaved(doc, ({ QUOTATION:'Quotation draft saved.', PURCHASE_ORDER:'Purchase Order recorded.', INVOICE:'Invoice generated.', RECEIPT:'Receipt issued.' })[type]);
  if (!source) return <SourcePicker type={type} onClose={onClose} onSelect={setSource} />;
  if (type === 'QUOTATION') return <QuotationDraft bookingId={source} onClose={onClose} onSaved={done} />;
  if (type === 'PURCHASE_ORDER') return <PurchaseOrder bookingId={source} onClose={onClose} onSaved={done} />;
  if (type === 'INVOICE') return <InvoiceGeneration id={source} onClose={onClose} onSaved={done} />;
  return <ReceiptGeneration id={source} onClose={onClose} onSaved={done} />;
}

function SourcePicker({ type, onClose, onSelect }) {
  const [term, setTerm] = useState('');
  const list = useListing();
  const [selection,setSelection] = useState('');
  const byInvoice = type === 'RECEIPT';
  const byTrip = type === 'INVOICE';
  const query = { reference:list.query,page:list.page,size:list.size,
    ...(byInvoice ? {type:'INVOICE'} : {status:byTrip ? 'COMPLETED' : 'PENDING'}) };
  const resource = useResource(byInvoice ? documentsEndpoint : byTrip ? '/trips' : '/bookings',query);
  const label = byInvoice ? 'Invoice' : byTrip ? 'Completed trip' : 'Pending booking';
  return <ActionModal title={action[type]} label="Continue" onClose={onClose}
    submitDisabled={!resource.data?.items.some((item) => item.id === selection)} onSubmit={() => selection} onSuccess={onSelect}>
    <div className="full">
      <Input label="Search booking reference" value={term} onChange={(e) => {setTerm(e.target.value);list.setSearch(e.target.value);setSelection('');}} />
      <Resource resource={resource}>{(data) => <>
        {data.items.length ? <Select label={label} value={selection} onChange={(e) => setSelection(e.target.value)}
          options={[[ '', 'Select a record'], ...data.items.map((item) => [item.id, [item.reference,item.bookingReference,item.customer?.fullName || item.customer?.name].filter(Boolean).join(' · ')])]} /> :
          <Empty title="No matching records" />}
        <Pagination {...data} onPage={(page) => {list.setPage(page);setSelection('');}} onSize={(size) => {list.setSize(size);list.setPage(0);setSelection('');}} />
      </>}</Resource>
    </div>
  </ActionModal>;
}

function BookingSummary({ booking }) {
  return <Card title={booking.reference}>
    <DocumentCustomer bookingId={booking.id} />
    <Facts items={[
      ['Pickup',booking.pickup?.address],['Drop-off',booking.dropoff?.address],['Service date (MYT)',dateTime(booking.pickupAt)],
      ['Vehicle category',booking.category?.name],['Stored estimated fare',money(booking.estimatedFare)],
    ]} />
  </Card>;
}
const futureDate = (value) => value && Date.parse(value + '+08:00') > Date.now();
function QuotationDraft({ bookingId, draft, onClose, onSaved }) {
  const { api } = useSession();
  const booking = useResource('/bookings/'+bookingId);
  const quotes = useResource('/quotations',{bookingId});
  const [valid,setValid] = useState(() => draft?.validUntil ? new Date(Date.parse(draft.validUntil)+8*3600000).toISOString().slice(0,16) : '');
  const [terms,setTerms] = useState(draft?.terms || '');
  const allowed = booking.data?.status === 'PENDING' && quotes.data && (draft ? quotes.data.some(q=>q.id===draft.id&&q.status==='DRAFT') : quoteCanDraft(quotes.data));
  return <ActionModal title={draft ? 'Edit Quotation Draft' : 'Create Quotation'} label="Save Draft"
    onClose={onClose} onSuccess={onSaved} submitDisabled={!allowed}
    onSubmit={() => {
      if (!futureDate(valid)) throw Error('Enter a validity time in the future (MYT).');
      return api(draft ? '/quotations/'+draft.id : '/quotations', {method:draft?'PUT':'POST',query:draft?undefined:{bookingId},
        body:{validUntil:localInstant(valid),terms:terms.trim()}});
    }}>
    <div className="full"><Resource resource={booking}>{(b) => <BookingSummary booking={b}/>}</Resource></div>
    <div className="full"><Resource resource={quotes}>{(items) => {
      const previous=items[0];
      return booking.data && !allowed ? <Feedback error>The booking must be Pending and any existing Draft or Approved quotation restricts new drafts.</Feedback> :
        !draft && previous ? <Feedback>Saving creates revision {previous.revision+1}. The server preserves prior records and may supersede an issued quotation.</Feedback> : null;
    }}</Resource></div>
    <Input label="Valid until (MYT)" type="datetime-local" required value={valid} onChange={(e)=>setValid(e.target.value)} />
    <label className="field full">Terms and conditions<textarea rows={4} maxLength={2000} value={terms} onChange={(e)=>setTerms(e.target.value)}/></label>
  </ActionModal>;
}

function PurchaseOrder({ bookingId, onClose, onSaved }) {
  const booking=useResource('/bookings/'+bookingId);
  return booking.data ? <PurchaseOrderForm booking={booking.data} onClose={onClose} onSaved={onSaved}/> :
    <Modal wide title="Record Purchase Order" onClose={onClose}><Resource resource={booking}>{() => null}</Resource></Modal>;
}
function PurchaseOrderForm({ booking, onClose, onSaved }) {
  const { api } = useSession();
  const bookingId=booking.id;
  const quotes=useResource('/quotations',{bookingId});
  const customer=useResource('/accounts/'+booking.customer.id);
  const orders=useResource(documentsEndpoint,{type:'PURCHASE_ORDER',reference:booking.reference},{all:true});
  const [fields,set]=useState({reference:'',date:'',amount:'',remarks:''});
  const [file,setFile]=useState(null);
  const quote=quotes.data && approvedQuote(quotes.data);
  const ready = Boolean(quotes.data && customer.data && orders.data);
  const unavailable = !ready ? null : customer.data.customer?.type !== 'CORPORATE' || booking.status !== 'PENDING'
    ? 'Purchase Orders require a Pending Corporate booking.'
    : orders.data.some(row=>row.bookingId===booking.id) ? 'This booking already has a Purchase Order.'
    : booking.quotationRequired && !quote ? 'An approved quotation is required before recording this Purchase Order.' : null;
  return <ActionModal title="Record Purchase Order" label="Record Purchase Order" onClose={onClose} onSuccess={onSaved}
    submitDisabled={!ready || Boolean(unavailable)} onSubmit={async()=>{
      if(!fields.reference.trim()) throw Error('Enter a Purchase Order reference.');
      if(!matchesAmount(fields.amount,booking.estimatedFare)) throw Error('The amount must equal the stored booking fare.');
      if(!file || file.type!=='application/pdf' || !file.size || await file.slice(0,5).text()!=='%PDF-') throw Error('Choose a valid PDF.');
      return api('/purchase-orders',{method:'POST',query:{bookingId},body:multipart('metadata',{
        ...fields,reference:fields.reference.trim(),amount:Number(fields.amount),...(quote?{quotationId:quote.id}:{}),
      },{document:file})});
    }}>
    <div className="full"><BookingSummary booking={booking}/></div>
    <div className="full"><Resource resource={customer}>{()=><Resource resource={orders}>{()=> <Resource resource={quotes}>{()=>
      unavailable ? <Feedback error>{unavailable}</Feedback> : <div className="form-grid">
        {quote && <p className="full">Related approved quotation {quote.number}</p>}
        <Input label="Purchase Order reference" required maxLength={120} value={fields.reference} onChange={(e)=>set({...fields,reference:e.target.value})}/>
        <Input label="Purchase Order date (MYT)" required type="date" max={malaysiaDate()} value={fields.date} onChange={(e)=>set({...fields,date:e.target.value})}/>
        <Input label="Amount (RM)" required inputMode="decimal" value={fields.amount} onChange={(e)=>set({...fields,amount:e.target.value})}/>
        <Input label="Purchase Order PDF" required type="file" accept="application/pdf,.pdf" onChange={(e)=>setFile(e.target.files[0]||null)}/>
        <label className="field full">Remarks<textarea maxLength={2000} rows={3} value={fields.remarks} onChange={(e)=>set({...fields,remarks:e.target.value})}/></label>
      </div>
    }</Resource>}</Resource>}</Resource></div>
  </ActionModal>;
}

const chargeItems=(charge)=>[
  ['Stored base fare',money(charge.baseFare)],['Actual toll',money(charge.tollFee)],['Actual parking',money(charge.parkingFee)],
  ['Extra service minutes',charge.extraMinutes],['Extra charge',money(charge.extraCharge)],['Final fare',money(charge.finalFare)],
];
function InvoiceGeneration({ id, onClose, onSaved }) {
  const trip=useResource('/trips/'+id);
  return trip.data ? <InvoiceForm trip={trip.data} onClose={onClose} onSaved={onSaved}/> :
    <Modal wide title="Generate Invoice" onClose={onClose}><Resource resource={trip}>{() => null}</Resource></Modal>;
}
function InvoiceForm({ trip: record, onClose, onSaved }) {
  const {api}=useSession();
  const invoices=useResource(documentsEndpoint,{type:'INVOICE',reference:record.bookingReference},{all:true});
  const existing=invoices.data?.find(row=>row.bookingId===record.bookingId);
  return <ActionModal title="Generate Invoice" label="Confirm and Generate Invoice"
    submitDisabled={record.status!=='COMPLETED'||!record.charges?.confirmedAt||!invoices.data||Boolean(existing)}
    onClose={onClose} onSuccess={onSaved} onSubmit={()=>api('/invoices',{method:'POST',query:{tripId:record.id}})
      .catch((error)=>{if(error.status===409) invoices.reload();throw error;})}>
    <div className="full">
      <p><strong>{record.bookingReference}</strong> · {record.customer?.name}</p>
      <p>{record.pickupAddress} → {record.dropoffAddress}</p>
      <p>{dateTime(record.pickupAt)} MYT</p>
      <Resource resource={invoices}>{()=>existing ?
        <a className="link" href={documentRoute('INVOICE',existing.id)}>View existing invoice {existing.reference}</a> : null}</Resource>
      {record.status==='COMPLETED' && record.charges?.confirmedAt ? <>
        <Facts items={chargeItems(record.charges)}/>
        <p>Confirm issuance using the stored final fare.</p>
      </> : <Feedback error>Complete the trip and confirm final charges before generating an invoice.</Feedback>}
    </div>
  </ActionModal>;
}
function ReceiptGeneration({id,onClose,onSaved}) {
  const invoice=useResource(documentPath('INVOICE',id));
  return invoice.data ? <ReceiptForm invoice={invoice.data.document} onClose={onClose} onSaved={onSaved}/> :
    <Modal wide title="Generate Receipt" onClose={onClose}><Resource resource={invoice}>{() => null}</Resource></Modal>;
}
function ReceiptForm({invoice,onClose,onSaved}) {
  const {api}=useSession();
  const booking=useResource('/bookings/'+invoice.bookingId);
  const reference=invoice.snapshot?.bookingReference||booking.data?.reference;
  const receipts=useResource(documentsEndpoint,{type:'RECEIPT',reference},{all:true,enabled:Boolean(reference)});
  const existing=receipts.data?.find(row=>row.bookingId===invoice.bookingId);
  const [values,set]=useState({amountReceived:'',paymentMethod:'',paymentDate:'',paymentReference:'',remarks:''});
  const [review,setReview]=useState(null);
  function submit(){
    if(!matchesAmount(values.amountReceived,invoice.amount)) throw Error('Only full payment matching the invoice can be recorded.');
    if(!values.paymentMethod.trim()) throw Error('Enter the payment method.');
    if(!values.paymentDate || Date.parse(values.paymentDate+'+08:00')>Date.now()) throw Error('Use a payment time at or before now (MYT).');
    return {...values,amountReceived:Number(values.amountReceived),paymentMethod:values.paymentMethod.trim(),paymentDate:localInstant(values.paymentDate)};
  }
  if(review) return <ActionModal key="confirm" title="Confirm Receipt Issuance" label="Confirm and Issue Receipt" onClose={()=>setReview(null)} onSuccess={onSaved}
    submitDisabled={!receipts.data||Boolean(existing)} onSubmit={()=>api('/receipts',{method:'POST',query:{invoiceId:invoice.id},body:review})
      .catch((error)=>{if(error.status===409) receipts.reload();throw error;})}>
    <div className="full"><Facts items={[[ 'Invoice',invoice.number],['Full payment',money(review.amountReceived)],['Method',review.paymentMethod],['Payment at (MYT)',dateTime(review.paymentDate)]]}/>
      {existing&&<a className="link" href={documentRoute('RECEIPT',existing.id)}>View existing receipt {existing.reference}</a>}
    </div>
    <label className="full"><input type="checkbox" required /> I confirm the full payment was received outside DilaDrive.</label>
  </ActionModal>;
  const control=(key,label,props={})=><Input label={label} value={values[key]} onChange={(e)=>set({...values,[key]:e.target.value})} {...props}/>;
  return <ActionModal key="entry" title="Generate Receipt" label="Review Receipt" onClose={onClose} onSuccess={setReview} submitDisabled={!receipts.data||Boolean(existing)} onSubmit={submit}>
    <div className="full"><Facts items={[[ 'Invoice',invoice.number],['Invoice amount',money(invoice.amount)]]}/>
      {booking.error&&!reference&&<Resource resource={booking}>{()=>null}</Resource>}
      <Resource resource={receipts}>{()=>existing ? <a className="link" href={documentRoute('RECEIPT',existing.id)}>View existing receipt {existing.reference}</a> : null}</Resource>
    </div>
    {control('amountReceived','Amount received (RM)',{required:true,inputMode:'decimal'})}
    {control('paymentMethod','Payment method',{required:true,maxLength:80})}
    {control('paymentDate','Payment date (MYT)',{required:true,type:'datetime-local'})}
    {control('paymentReference','Payment reference',{maxLength:120})}
    <label className="field full">Remarks<textarea maxLength={2000} rows={3} value={values.remarks} onChange={(e)=>set({...values,remarks:e.target.value})}/></label>
  </ActionModal>;
}
