import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { ActionModal, Facts, RecordDetails } from '../components/Management';
import { Appointment, OperationalList, Resource, bookingStatuses, money, useOperationsList } from '../components/Operations';
import { Button, Card, DataTable, Empty, Feedback, Select, StatusBadge } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { dateTime } from '../utils/format';

const reassignmentStatuses = ['ASSIGNED','IN_PROGRESS'];
function currentStatus(b) {
  if (b.assignment?.status) return b.assignment.status;
  if (b.status === 'PENDING') return 'HELD';
  if (b.assignedResource) return b.status === 'COMPLETED' ? 'COMPLETED' : 'CONFIRMED';
  return null;
}
export function Assignments({ id, onClose, feedback }) {
  const list = useOperationsList('/bookings');
  const columns = [
    { label: 'Booking', render: (b) => <Appointment booking={b} /> },
    { label: 'Driver', render: (b) => (b.assignment?.resource || b.assignedResource)?.driverName || '—' },
    { label: 'Vehicle', render: (b) => (b.assignment?.resource || b.assignedResource)?.registrationNumber || '—' },
    { label: 'Category', render: (b) => b.category?.name },
    { label: 'Assignment', render: (b) => currentStatus(b) ? <StatusBadge value={currentStatus(b)} /> : 'No current assignment returned' },
    { label: 'Actions', render: (b) => <a className="link" href={'#assignments/' + b.id}>View assignment</a> },
  ];
  const [revision, setRevision] = useState(0);
  return <>
    <Feedback>Assignments are shown by booking. Trip details provide recorded assignment history.</Feedback>
    <OperationalList title="Assignments by booking" statuses={bookingStatuses} model={list} columns={columns} empty="No matching bookings" />
    {id && <AssignmentDialog key={id + ':' + revision} id={id} onClose={onClose} onChange={() => {
      setRevision((v) => v + 1);
      list.resource.reload();
      feedback('Trip reassigned.');
    }} />}
  </>;
}
function AssignmentDialog({ id, onClose, onChange }) {
  const [decision, setDecision] = useState(null);
  if (decision) return <Reassign booking={decision} onClose={() => setDecision(null)} onSaved={onChange} />;
  return <RecordDetails path={'/bookings/' + id} title="Assignment detail and history" onClose={onClose}>
    {(b) => <>
      <Card title={b.reference} action={currentStatus(b) && <StatusBadge value={currentStatus(b)} />}>
        <Facts items={[
          ['Customer', b.customer?.fullName], ['Pickup (MYT)', dateTime(b.pickupAt)],
          ['Reserved from', dateTime(b.assignment?.reservedFrom)], ['Reserved until', dateTime(b.assignment?.reservedUntil)],
          ['Assignment confirmed at', dateTime(b.assignment?.confirmedAt)],
          ['Booked category', b.category?.name], ['Stored estimate', money(b.estimatedFare)],
          ['Driver', (b.assignment?.resource || b.assignedResource)?.driverName || 'Not returned'],
          ['Vehicle', (b.assignment?.resource || b.assignedResource)?.registrationNumber || 'Not returned'],
        ]} />
      </Card>
      {b.status === 'PENDING' && <a className="link" href={'#bookings/' + b.id}>Review held booking</a>}
      {b.assignedResource && <TripHistoryLookup booking={b} onReassign={() => setDecision(b)} />}
      {!b.assignedResource && <Empty title="No trip history available for this booking" />}
    </>}
  </RecordDetails>;
}

function TripHistoryLookup({ booking, onReassign }) {
  const matches = useResource('/trips', { reference: booking.reference }, { all: true });
  return <Resource resource={matches}>{(items) => {
    const trip = items.find((item) => item.bookingId === booking.id);
    return trip ? <HistoryDetail tripId={trip.id} booking={booking} onReassign={onReassign} /> : <Empty title="No trip returned for this booking" />;
  }}</Resource>;
}
function HistoryDetail({ tripId, booking, onReassign }) {
  const resource = useResource('/trips/' + tripId);
  return <Resource resource={resource}>{(trip) => <>
    <AssignmentHistory history={trip.assignmentHistory} />
    <div className="row">
      <a className="link" href={'#trips/' + trip.id}>View Trip</a>
      {reassignmentStatuses.includes(booking.status) && ['ASSIGNED','ON_THE_WAY','ARRIVED_PICKUP'].includes(trip.status) &&
        !trip.milestones?.pickedUpAt && <Button onClick={onReassign}>Reassign Trip</Button>}
    </div>
  </>}</Resource>;
}
export function AssignmentHistory({ history = [] }) {
  return <Card title="Assignment history" flush>
    <DataTable items={history} empty="No assignment history returned" columns={[
      { label: 'Driver', render: (row) => row.driverName },
      { label: 'Vehicle', render: (row) => row.registrationNumber },
      { label: 'Assignment status', render: (row) => <StatusBadge value={row.status} /> },
      { label: 'Reserved from', render: (row) => dateTime(row.reservedFrom) },
      { label: 'Reserved until', render: (row) => dateTime(row.reservedUntil) },
      { label: 'Confirmed at', render: (row) => dateTime(row.confirmedAt) },
    ]} />
  </Card>;
}
function Reassign({ booking, onClose, onSaved }) {
  const { api } = useSession();
  const options = useResource('/bookings/' + booking.id + '/replacement-resources');
  const latest = useResource('/bookings/' + booking.id);
  const [vehicle, setVehicle] = useState('');
  const [reason, setReason] = useState('');
  const [emergency, setEmergency] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const current = latest.data || booking;
  const remaining = Date.parse(current.pickupAt) - now;
  const suggested = remaining > 0 && remaining < 120 * 60000;
  return <ActionModal title="Reassign Trip" label="Confirm Reassignment" onClose={onClose} onSuccess={onSaved}
    submitDisabled={!latest.data || !options.data?.resources.some((item) => item.vehicleId === vehicle)} onSubmit={() => {
      if (emergency && !reason.trim()) throw Error('Enter an emergency reassignment reason.');
      return api('/bookings/' + booking.id + '/reassign', {
        method: 'POST', body: { expectedAssignmentId: options.data.currentAssignmentId, replacementVehicleId: vehicle,
          emergency, ...(reason.trim() ? { reason: reason.trim() } : {}) },
      }).catch((error) => {
        if (error.status === 409 && !/emergency/i.test(error.message)) {
          latest.reload();
          options.reload();
        }
        throw error;
      });
    }}>
    <div className="full"><Facts items={[
      ['Booking', current.reference], ['Pickup', dateTime(current.pickupAt)],
      ['Time before pickup (local estimate)', remaining > 0 ? Math.floor(remaining / 60000) + ' minutes' : 'Pickup time reached'],
      ['Current Driver', current.assignedResource?.driverName], ['Current Vehicle', current.assignedResource?.registrationNumber],
      ['Booked category', current.category?.name], ['Stored fare', money(current.estimatedFare)],
    ]} /></div>
    {latest.error && <div className="full"><Resource resource={latest}>{() => null}</Resource></div>}
    <div className="full"><Resource resource={options}>{({ resources }) => resources.length ?
      <Select label="Replacement Driver and Vehicle" required value={vehicle} options={[[ '', 'Select a replacement'],
        ...resources.map((r) => [r.vehicleId, r.driverName + ' · ' + r.registrationNumber])]} onChange={(e) => setVehicle(e.target.value)} /> :
      <Empty title="No eligible replacements returned" />}</Resource></div>
    <label className="full"><input type="checkbox" checked={emergency} onChange={(e) => setEmergency(e.target.checked)} /> Emergency reassignment</label>
    {suggested && <div className="full"><Feedback>Pickup is estimated to be less than 120 minutes away. Emergency reassignment requires a reason. The server checks the cutoff.</Feedback></div>}
    <label className="field full">Reassignment reason<textarea rows={4} required={emergency} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
  </ActionModal>;
}
