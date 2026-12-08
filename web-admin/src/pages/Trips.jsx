import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { ActionModal, Facts, ProtectedImage, RecordDetails } from '../components/Management';
import { OperationalList, money, tripStatuses, useOperationsList } from '../components/Operations';
import { Button, Card, Feedback, Input, StatusBadge } from '../components/ui';
import { dateTime } from '../utils/format';
import { AssignmentHistory } from './Assignments';
import { documentRoute, RelatedDocuments, workflowRoute } from '../components/DocumentSupport';

const url = '/trips';
export function Trips({ id, onClose, feedback }) {
  const list = useOperationsList(url);
  const [mode, setMode] = useState(null);
  const [revision, setRevision] = useState(0);
  const closeDetail = () => { setMode(null); onClose(); };
  const columns = [
    { label: 'Booking', render: (trip) => <strong>{trip.bookingReference}</strong> },
    { label: 'Customer', render: (trip) => trip.customer?.name || '—' },
    { label: 'Driver', render: (trip) => trip.driverName || '—' },
    { label: 'Vehicle', render: (trip) => trip.vehicle?.registrationNumber || '—' },
    { label: 'Pickup (MYT)', render: (trip) => dateTime(trip.pickupAt) },
    { label: 'Status', render: (trip) => <StatusBadge value={trip.status} /> },
    { label: 'Actions', render: (trip) => <a className="link" href={'#trips/' + trip.id}>View Trip</a> },
  ];
  return <>
    <OperationalList title="Trips" statuses={tripStatuses} model={list} columns={columns} empty="No trips found" />
    {id && !mode && <RecordDetails key={id + ':' + revision} path={url + '/' + id} title="Trip details" onClose={closeDetail}>
      {(trip) => <TripFacts trip={trip} onProof={() => setMode('proof')} onCharges={() => setMode('charges')} />}
    </RecordDetails>}
    {id && mode === 'proof' && <ProtectedImage path={url + '/' + id + '/proof'} title="Proof of Service" onClose={() => setMode(null)} />}
    {id && mode === 'charges' && <ChargeForm id={id} onClose={() => setMode(null)} onSaved={() => {
      setMode(null); setRevision((n) => n + 1); list.resource.reload(); feedback('Final charges confirmed.');
    }} />}
  </>;
}
function TripFacts({ trip, onProof, onCharges }) {
  return <>
    <Card title={trip.bookingReference} action={<StatusBadge value={trip.status} />}>
      <Facts items={[
        ['Customer', trip.customer?.name], ['Contact', trip.customer?.phone], ['Assigned Driver', trip.driverName],
        ['Vehicle', trip.vehicle ? [trip.vehicle.registrationNumber, trip.vehicle.brand, trip.vehicle.model].filter(Boolean).join(' · ') : '—'],
        ['Pickup', trip.pickupAddress], ['Drop-off', trip.dropoffAddress], ['Pickup time (MYT)', dateTime(trip.pickupAt)],
        ['Passengers', trip.passengers], ['Estimated fare', money(trip.estimatedFare)],
        ['Flight', trip.flight ? trip.flight.number + ' · ' + dateTime(trip.flight.at) : '—'],
        ['Special requests', trip.specialRequest || '—'],
      ]} />
      <a className="link" href={'#bookings/' + trip.bookingId}>View Booking</a>
    </Card>
    <Card title="Trip progress">
      <ol className="timeline">{[
        ['Assigned', trip.assignmentConfirmedAt, true], ['On the Way', trip.milestones?.onTheWayAt],
        ['Arrived at Pickup', trip.milestones?.arrivedPickupAt], ['Passenger Picked Up', trip.milestones?.pickedUpAt],
        ['Arrived at Destination', trip.milestones?.arrivedDestinationAt], ['Completed', trip.milestones?.completedAt],
      ].map(([label, at, confirmed], i) => <li key={label} className={at || confirmed ? 'done' : undefined}>
        <span className="dot" aria-hidden>{i + 1}</span>
        <div><strong>{label}</strong><small>{at ? dateTime(at) : confirmed ? 'Timestamp not returned' : 'Not recorded'}</small></div>
      </li>)}</ol>
    </Card>
    <Card title="Proof of Service">
      {trip.proofAvailable ? <>
        <p className="hint">Uploaded (MYT) {dateTime(trip.proofUploadedAt)}</p>
        <Button variant="ghost" onClick={onProof}>View Proof of Service</Button>
      </> : <p>No proof image is available.</p>}
    </Card>
    <AssignmentHistory history={trip.assignmentHistory} />
    <Card title="Final charges">
      {trip.charges ? <ChargeFacts charge={trip.charges} /> : trip.status === 'COMPLETED' ?
        <Button onClick={onCharges}>Review Final Charges</Button> : <p>Final charges are available after completion.</p>}
    </Card>
    <Card title="Invoice and receipt">
      <RelatedDocuments booking={{ id:trip.bookingId,reference:trip.bookingReference }} types={['INVOICE','RECEIPT']}>
        {(records) => {
          const invoice=records.find((row)=>row.type==='INVOICE');
          const receipt=records.find((row)=>row.type==='RECEIPT');
          return <div className="row">
            {invoice ? <a className="link" href={documentRoute('INVOICE',invoice.id)}>View Invoice {invoice.reference}</a> :
              trip.status==='COMPLETED' && trip.charges?.confirmedAt ? <a className="btn primary" href={workflowRoute('INVOICE',trip.id)}>Generate Invoice</a> :
                <p>Invoice requires completed trip and confirmed charges.</p>}
            {receipt ? <a className="link" href={documentRoute('RECEIPT',receipt.id)}>View Receipt {receipt.reference}</a> :
              invoice ? <a className="btn ghost" href={workflowRoute('RECEIPT',invoice.id)}>Generate Receipt</a> : null}
          </div>;
        }}
      </RelatedDocuments>
    </Card>
  </>;
}
function ChargeFacts({ charge }) {
  return <Facts items={[
    ['Stored base fare', money(charge.baseFare)], ['Actual toll', money(charge.tollFee)], ['Actual parking', money(charge.parkingFee)],
    ['Extra service minutes', charge.extraMinutes], ['Stored extra hourly rate', money(charge.extraHourRate)],
    ['Extra charge', money(charge.extraCharge)], ['Final fare', money(charge.finalFare)],
    ...(charge.confirmedAt ? [['Confirmed at (MYT)', dateTime(charge.confirmedAt)], ['Confirmed by (account ID)', charge.confirmedBy]] : []),
  ]} />;
}
function ChargeForm({ id, onClose, onSaved }) {
  const { api } = useSession();
  const [draft, setDraft] = useState({ tollFee: '0', parkingFee: '0', extraMinutes: '0' });
  const [review, setReview] = useState(null);
  const endpoint = url + '/' + id + '/charges/';
  if (review) return <ActionModal key="confirm" title="Confirm Final Charges" label="Confirm Charges" onClose={() => setReview(null)}
    onSubmit={() => api(endpoint + 'confirm', { method:'POST',body:review.request })} onSuccess={onSaved}>
    <div className="full"><ChargeFacts charge={review.estimate} /></div>
    <div className="full"><Feedback>Confirm the itemized totals returned by the server.</Feedback></div>
  </ActionModal>;
  const set = (key) => (e) => setDraft((old) => ({ ...old, [key]: e.target.value }));
  return <ActionModal key="preview" title="Review Final Charges" label="Preview Charges" onClose={onClose} onSuccess={setReview}
    onSubmit={async () => {
      const request = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, Number(value)]));
      const estimate = await api(endpoint + 'preview', { method:'POST',body:request });
      return { request, estimate };
    }}>
    <Input label="Actual toll (RM)" type="number" min="0" max="9999999999.99" step="0.01" required value={draft.tollFee} onChange={set('tollFee')} />
    <Input label="Actual parking (RM)" type="number" min="0" max="9999999999.99" step="0.01" required value={draft.parkingFee} onChange={set('parkingFee')} />
    <Input label="Extra service minutes" type="number" min="0" max="2147483647" step="1" required value={draft.extraMinutes} onChange={set('extraMinutes')} />
  </ActionModal>;
}
