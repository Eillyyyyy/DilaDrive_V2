import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { Button, Card, Feedback, Modal, Select, StatusBadge, statusLabel } from '../components/ui';
import { ActionModal, Facts } from '../components/Management';
import { Appointment, OperationalList, Resource, bookingStatuses, money, required, show, useOperationsList } from '../components/Operations';
import { useResource } from '../hooks/useResource';
import { documentRoute, workflowRoute } from '../components/DocumentSupport';
import { dateTime } from '../utils/format';

export function Bookings({ id, feedback, onClose }) {
  const list = useOperationsList('/bookings');
  const [record, setRecord] = useState(null);
  const columns = [
    { label: 'Booking', render: (b) => <Appointment booking={b} /> },
    { label: 'Route', render: (b) => <>{b.pickup?.address} → {b.dropoff?.address}</> },
    { label: 'Category', render: (b) => b.category?.name },
    { label: 'Estimated fare', render: (b) => money(b.estimatedFare) },
    { label: 'Status', render: (b) => <StatusBadge value={b.status} /> },
    { label: 'Actions', render: (b) => <div className="row"><Button variant="ghost" size="small" onClick={() => setRecord({ id: b.id })}>View Booking</Button>
      {b.status === 'PENDING' && <>
        <Button size="small" onClick={() => setRecord({ id: b.id, action: 'approve' })}>Verify</Button>
        <Button size="small" variant="danger-outline" onClick={() => setRecord({ id: b.id, action: 'reject' })}>Reject</Button>
      </>}</div> },
  ];
  return <>
    <OperationalList title="Bookings" statuses={bookingStatuses} model={list} columns={columns} empty="No bookings found" />
    {(id || record) && <BookingDialog key={id || record.id} id={id || record.id} initialAction={record?.action}
      onClose={id ? onClose : () => setRecord(null)} onChange={list.resource.reload} feedback={feedback} />}
  </>;
}

export function BookingDialog({ id, initialAction, onClose, onChange, feedback }) {
  const [mode, setMode] = useState(initialAction || 'detail');
  const resource = useResource('/bookings/' + id);
  const back = () => setMode('detail');
  function saved(result) {
    resource.reload();
    onChange();
    feedback(result.status === 'REJECTED' ? 'Booking rejected.' : 'Booking verified and assigned.');
    back();
  }
  if (mode !== 'detail' && resource.data?.status === 'PENDING') {
    return <BookingDecision booking={resource.data} reject={mode === 'reject'}
      onClose={() => { back(); resource.reload(); }} onSaved={saved} />;
  }
  return <Modal wide title="Booking details" onClose={onClose} footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
    <Resource resource={resource}>{(booking) => <BookingFacts booking={booking} onAction={setMode} />}</Resource>
  </Modal>;
}

function BookingCustomer({ booking }) {
  const { customer } = booking;
  const resource = useResource('/accounts/' + customer.id);
  return <Card title="Customer">
    <Resource resource={resource}>{({ account, customer: details }) => <Facts items={[
      ['Name', account.fullName], ['Type', statusLabel(details?.type) || 'Not available'], ['Company', details?.companyName || '—'],
      ['Email', account.email], ['Phone', account.phone], ['Verification', details?.verificationStatus ? <StatusBadge value={details.verificationStatus} /> : 'Not available'],
    ]} />}</Resource>
  </Card>;
}

function BookingDocuments({ booking }) {
  const quotes = useResource('/quotations', { bookingId: booking.id });
  const orders = useResource('/business-documents', { type: 'PURCHASE_ORDER', reference: booking.reference }, { all: true });
  return <Card title="Document requirements">
    <Facts items={[[ 'Quotation', required(booking.quotationRequired)], ['Purchase Order', required(booking.purchaseOrderRequired)]]} />
    <div className="operations-stack">
      <Resource resource={quotes}>{(records) => <>
        {records.length ? <ul className="finance-records">{records.map((q) => <li key={q.id}>
          <a className="link" href={documentRoute('QUOTATION',q.id)}>{q.number}</a> · <StatusBadge value={q.status}/>
        </li>)}</ul> : <p>No quotation recorded.</p>}
        {booking.status === 'PENDING' && !['DRAFT','APPROVED'].includes(records[0]?.status) &&
          <a className="link" href={workflowRoute('QUOTATION',booking.id)}>Create Quotation</a>}
      </>}</Resource>
      <Resource resource={orders}>{(records) => {
        const own = records.filter((record) => record.bookingId === booking.id);
        return own.length ? <ul className="finance-records">{own.map((record) => <li key={record.id}>
          <a className="link" href={documentRoute('PURCHASE_ORDER',record.id)}>{record.reference}</a>
        </li>)}</ul> : <><p>No Purchase Order recorded.</p>{booking.status === 'PENDING' &&
          <a className="link" href={workflowRoute('PURCHASE_ORDER',booking.id)}>Check Purchase Order eligibility</a>}</>;
      }}</Resource>
    </div>
  </Card>;
}

export function BookingFacts({ booking: b, onAction }) {
  const luggage = b.luggage;
  return <>
    <Card title={b.reference} action={<StatusBadge value={b.status} />}>
      <Facts items={[
        ['Created (MYT)', dateTime(b.createdAt)], ['Pickup', b.pickup?.address], ['Drop-off', b.dropoff?.address], ['Pickup time (MYT)', dateTime(b.pickupAt)], ['Estimated service end (MYT)', dateTime(b.estimatedEndAt)],
        ['Road distance', b.distanceKm == null ? 'Not available' : b.distanceKm + ' km'], ['Scheduling buffer', b.bufferMinutes + ' min'],
        ['Passengers', b.passengers], ['Luggage', luggage ? 'Small ' + luggage.small + ' · Medium ' + luggage.medium + ' · Large ' + luggage.large : 'Not available'],
        ['Luggage points', luggage ? luggage.small + 2 * luggage.medium + 3 * luggage.large : 'Not available'],
        ['Special requests', show(b.specialRequest)], ['Flight', b.flight ? b.flight.number + ' · ' + dateTime(b.flight.at) : '—'],
      ]} />
    </Card>
    <BookingCustomer booking={b} />
    <Card title="Vehicle and fare">
      <Facts items={[
        ['Category', b.category?.name], ['Stored rate per km', money(b.rateSnapshot)], ['Estimated fare', money(b.estimatedFare)],
        ['Extra hourly rate', money(b.extraHourRateSnapshot)],
        ['Driver', (b.assignment?.resource || b.assignedResource)?.driverName || 'Not returned'],
        ['Vehicle', (b.assignment?.resource || b.assignedResource)?.registrationNumber || 'Not returned'],
        ...(b.assignment ? [['Assignment status', <StatusBadge value={b.assignment.status} />],
          ['Reserved from',dateTime(b.assignment.reservedFrom)],['Reserved until',dateTime(b.assignment.reservedUntil)],
          ['Assignment confirmed at',dateTime(b.assignment.confirmedAt)]] : []),
      ]} />
    </Card>
    <BookingDocuments booking={b} />
    <Card title="Verification">
      <Facts items={[
        ['Decision', b.status === 'PENDING' ? 'Pending review' : b.verifiedAt ? (b.status === 'REJECTED' ? 'Rejected' : 'Approved') : 'Not available'],
        ['Verified by (account ID)', b.verifiedBy || '—'], ['Timestamp', dateTime(b.verifiedAt)], ...(b.rejectionReason ? [['Rejection reason', b.rejectionReason]] : []),
      ]} />
      {b.status === 'PENDING' && onAction && <div className="row operations-stack">
        <Button onClick={() => onAction('approve')}>Verify and Assign</Button>
        <Button variant="danger-outline" onClick={() => onAction('reject')}>Reject Booking</Button>
      </div>}
      {!['PENDING','CANCELLED','REJECTED'].includes(b.status) && <a className="link" href={'#assignments/' + b.id}>View assignment and history</a>}
    </Card>
  </>;
}

function BookingDecision({ booking, reject, onClose, onSaved }) {
  const { api } = useSession();
  const [reason, setReason] = useState('');
  const [vehicle, setVehicle] = useState('');
  return <ActionModal title={reject ? 'Reject Booking' : 'Verify and Assign'} label={reject ? 'Confirm Rejection' : 'Verify and Assign'}
    onClose={onClose} onSuccess={onSaved} onSubmit={() => {
      if (reject && !reason.trim()) throw Error('Enter the rejection reason.');
      return api('/bookings/' + booking.id + '/decision', { method: 'POST', body: reject
        ? { decision: 'REJECT', reason: reason.trim() }
        : { decision: 'APPROVE', ...(vehicle ? { replacementVehicleId: vehicle } : {}) } });
    }}>
    <div className="full"><Appointment booking={booking} /></div>
    {reject ? <label className="field full">Rejection reason<textarea required rows={4} value={reason} onChange={(e) => setReason(e.target.value)} /></label> :
      <>
        <div className="full"><BookingCustomer booking={booking} /></div>
        <div className="full"><BookingDocuments booking={booking} /></div>
        <div className="full"><Facts items={[[ 'Booked category', booking.category?.name], ['Stored estimate', money(booking.estimatedFare)],
          ['Passengers', booking.passengers]]} /></div>
        <div className="full"><Feedback>{booking.assignment?.resource
          ? 'Held: ' + booking.assignment.resource.driverName + ' · ' + booking.assignment.resource.registrationNumber
          : 'The booking response did not return the held pair.'} The server checks eligibility, documents and availability when you confirm.</Feedback></div>
        <div className="full"><ApprovalOptions id={booking.id} value={vehicle} onChange={setVehicle} /></div>
      </>}
  </ActionModal>;
}

function ApprovalOptions({ id, value, onChange }) {
  const options = useResource('/bookings/' + id + '/replacement-resources');
  return <>
    <Resource resource={options}>{({ resources }) => <>
      <Select label="Driver and vehicle" value={value}
        options={[[ '', 'Keep the existing held pair'], ...resources.map((r) => [r.vehicleId, r.driverName + ' · ' + r.registrationNumber])]}
        onChange={(e) => onChange(e.target.value)} />
      <Button size="small" variant="ghost" onClick={() => { onChange(''); options.reload(); }}>Reload eligible replacements</Button>
      {value && <ReplacementFacts pair={resources.find((option) => option.vehicleId === value)} />}
    </>}</Resource>
  </>;
}

function ReplacementFacts({ pair }) {
  if (!pair) return null;
  return <ReplacementDetails pair={pair} />;
}
function ReplacementDetails({ pair }) {
  const vehicle = useResource('/vehicles/' + pair.vehicleId);
  const driver = useResource('/accounts/' + pair.driverId);
  return <div className="operations-stack">
    <Resource resource={vehicle}>{(v) => <Facts items={[
      ['Passenger capacity', v.passengerCapacity], ['Luggage capacity', v.luggageCapacity],
      ['Category', v.category?.name], ['Roadtax expiry', v.roadtaxExpiryDate],
    ]} />}</Resource>
    <Resource resource={driver}>{(d) => <Facts items={[
      ['Driver account status', statusLabel(d.account?.status)], ['Licence expiry', d.driver?.licenceExpiryDate],
    ]} />}</Resource>
  </div>;
}
