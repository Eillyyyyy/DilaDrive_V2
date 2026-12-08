import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { Button, Modal } from './ui';
import { Resource } from './Operations';
import { useResource } from '../hooks/useResource';

export const documentTypes = ['QUOTATION','PURCHASE_ORDER','INVOICE','RECEIPT'];
export const documentNames = { QUOTATION:'Quotation', PURCHASE_ORDER:'Purchase Order', INVOICE:'Invoice', RECEIPT:'Receipt' };
export const documentsEndpoint = '/business-documents';
export const documentPath = (type, id) => documentsEndpoint + '/' + type + '/' + id;
export const documentRoute = (type, id) => '#documents/' + type + (id ? '/' + id : '');
export const workflowRoute = (type, id) => documentRoute(type) + '/new' + (id ? '/' + id : '');
export const localInstant = (value) => new Date(value + '+08:00').toISOString();
export const moneyInput = (value) => /^\d{1,10}(?:\.\d{1,2})?$/.test(value);
export const matchesAmount = (value, amount) => moneyInput(value) && Number(value) === Number(amount);

function safeName(disposition, fallback) {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition || '')?.[1];
  const plain = /filename=(?:"([^"]+)"|([^;]+))/i.exec(disposition || '');
  let name = plain?.[1] || plain?.[2];
  if (encoded) { try { name = decodeURIComponent(encoded); } catch { /* Keep the plain filename. */ } }
  return name?.trim().split(/[\\/]/).at(-1)?.replace(/[\x00-\x1f\x7f]/g, '') || fallback;
}

export function PdfPreview({ type, id, onClose }) {
  const { api } = useSession();
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let url;
    api(documentPath(type,id) + '/pdf', { binary: 'withHeaders', signal: controller.signal }).then(({ blob, disposition }) => {
      if (controller.signal.aborted) return;
      if (blob.type !== 'application/pdf' || !blob.size) throw Error('The server did not return a PDF.');
      url = URL.createObjectURL(blob);
      setFile({ url, name: safeName(disposition, type.toLowerCase() + '-' + id + '.pdf') });
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [api, type, id, attempt]);
  return <Modal wide title={documentNames[type] + ' PDF preview'} onClose={onClose} footer={<>
    {file && <a className="btn primary" href={file.url} download={file.name}>Download PDF</a>}
    <Button variant="ghost" onClick={onClose}>Close preview</Button>
  </>}>
    <Resource resource={{ loading, error, data: file, reload: () => { setError(null); setLoading(true); setAttempt((n) => n+1); } }}>
      {({ url }) => <object className="finance-pdf" data={url} type="application/pdf" aria-label={documentNames[type] + ' PDF'}>
        <p>PDF preview is unavailable in this browser. Use Download PDF.</p>
      </object>}
    </Resource>
  </Modal>;
}

export function DocumentCustomer({ bookingId, snapshot }) {
  const booking = useResource('/bookings/' + bookingId);
  return <Resource resource={booking}>{(record) => <DocumentCustomerAccount customer={record.customer} snapshot={snapshot} />}</Resource>;
}
function DocumentCustomerAccount({ customer, snapshot }) {
  const profile = useResource('/accounts/' + customer.id);
  return <>
    <strong>{snapshot?.customer || customer.fullName}</strong>
    <small>{profile.data?.customer?.type ? (profile.data.customer.type === 'CORPORATE' ? 'Corporate' : 'Individual') : profile.error ? 'Type unavailable' : 'Loading type…'}</small>
  </>;
}

export function RelatedDocuments({ booking, types, children }) {
  const records = useResource(documentsEndpoint, { reference: booking.reference }, { all: true });
  return <Resource resource={records}>{(data) => children(data.filter((d) => d.bookingId === booking.id && types.includes(d.type)))}</Resource>;
}
