import { DAY, TZ_OFFSET, LUGGAGE_UNITS, EXPIRY_WARNING_DAYS, REASSIGN_WINDOW_MIN } from '../domain/constants.js';
export { COMPANY } from '../domain/constants.js';
export const dayStart = (time) => Math.floor((time + TZ_OFFSET) / DAY) * DAY - TZ_OFFSET;
export const categoryOf = (s, id) => s.pricing.categories.find(c => c.id === id);
export const placeById = (place) => ({ name: place?.address ?? '—', area: '' });
export const luggageUnits = (l) => Object.entries(LUGGAGE_UNITS).reduce((sum, [k, v]) => sum + (Number(l?.[k]) || 0) * v, 0);
export const windowOf = (s, b) => [b.pickupAt, b.status === 'IN_PROGRESS' ? Math.max(b.estimatedEnd, s.now) : b.estimatedEnd];
const assignment = (s, id, statuses) => s.assignments.findLast(a => a.bookingId === id && statuses.includes(a.status));
export const heldAssignment = (s, id) => assignment(s, id, ['HELD']);
export const activeAssignment = (s, id) => assignment(s, id, ['CONFIRMED']);
export const latestAssignment = (s, id) => assignment(s, id, ['CONFIRMED', 'COMPLETED']);
export const tripFor = (s, id) => s.trips.find(t => t.bookingId === id);
export const vehicleOfDriver = (s, d) => s.vehicles.find(v => v.id === d?.vehicleId);
export const driverOfVehicle = (s, id) => s.drivers.find(d => d.id === s.vehicles.find(v => v.id === id)?.driverId);
export const expiryState = (s, time) => time == null || dayStart(time) < dayStart(s.now) ? 'expired' : time - s.now <= EXPIRY_WARNING_DAYS * DAY ? 'soon' : 'valid';
export const quoteState = (s, q) => q.status === 'ISSUED' && q.validUntil < s.now ? 'EXPIRED' : q.status;
export const quotesFor = (s, id) => s.quotations.filter(q => q.bookingId === id);
export function canCreateQuote(s, b) {
  if (b.status !== 'PENDING') return false;
  const latest = quotesFor(s, b.id).reduce((current, quote) => !current || quote.revision > current.revision ? quote : current, null);
  return !latest || !['DRAFT', 'APPROVED'].includes(latest.status);
}
export const openQuote = (s, id) => quotesFor(s, id).find(q => ['DRAFT', 'ISSUED', 'APPROVED'].includes(quoteState(s, q)));
export const approvedQuote = (s, id) => quotesFor(s, id).find(q => q.status === 'APPROVED');
export const poFor = (s, id) => s.purchaseOrders.find(p => p.bookingId === id);
export const receiptFor = (s, id) => s.receipts.find(r => r.invoiceId === id);
export const isOverdue = (s, b) => ['PENDING', 'ASSIGNED'].includes(b.status) && b.pickupAt <= s.now;
export function readiness(s, b) {
  const c = s.customers.find(a => a.id === b.customerId);
  return [
    { key: 'pending', ok: b.status === 'PENDING', label: 'Booking is Pending' },
    { key: 'customer', ok: c?.active && c.verification === 'VERIFIED', label: 'Customer is verified and active' },
    { key: 'time', ok: b.pickupAt > s.now, label: 'Pickup time is still in the future' },
    ...(b.quotationRequested ? [{ key: 'quote', ok: !!approvedQuote(s,b.id), label: 'Requested quotation is approved' }] : []),
    ...(b.poRequested ? [{ key: 'po', ok: !!poFor(s,b.id), label: 'Requested Purchase Order is recorded' }] : []),
  ];
}
export function commitments(s, exclude) {
  return s.assignments.filter(a => a.bookingId !== exclude && ['CONFIRMED', 'HELD'].includes(a.status))
    .map(a => ({ ...a, booking: s.bookings.find(b => b.id === a.bookingId) })).filter(a => a.booking);
}
export function pairsFor(s, b) {
  const resources = s.replacements?.bookingId === b.id ? s.replacements.resources : [];
  return { eligible: resources.flatMap(r => {
    const driver = s.drivers.find(d => d.id === r.driverId), vehicle = s.vehicles.find(v => v.id === r.vehicleId);
    return driver && vehicle ? [{ driver, vehicle, issues: [] }] : [];
  }), unavailable: [] };
}
export const pairIssues = (s, d, b) => pairsFor(s,b).eligible.some(p => p.driver.id === d?.id) || heldAssignment(s,b.id)?.driverId === d?.id
  ? [] : ['Eligibility has not been confirmed by the server.'];
export function reassignWindow(s, b) {
  const remaining = b.pickupAt - s.now, minutes = Math.floor(remaining / 60000);
  if (!['ASSIGNED', 'IN_PROGRESS'].includes(b.status) || remaining <= 0) return { allowed: false, minutes, reason: 'Only a confirmed assignment before pickup can be reassigned.' };
  return { allowed: true, minutes, emergency: remaining < REASSIGN_WINDOW_MIN * 60000 };
}
export const baseFare = (distance, rate) => Math.round(distance * rate * 100) / 100;
export function invoiceLines(b, c) {
  return [{ label: 'Base fare', amount: c?.base ?? b.estimatedFare },
    { label: 'Toll', amount: Number(c?.toll || 0) }, { label: 'Parking', amount: Number(c?.parking || 0) },
    { label: 'Additional service time', amount: Number(c?.extraCharge ?? ((c?.additionalServiceMinutes || 0) * (b.extraHourRate ?? 60) / 60)) }]
    .filter((line, i) => i === 0 || line.amount !== 0);
}
export const total = (lines) => lines.reduce((sum,l) => sum + l.amount, 0);
export function availableDriversNow(s) {
  const busy = new Set(commitments(s).filter(a => a.pickupAt <= s.now && a.endedAt > s.now).map(a => a.driverId));
  return s.drivers.filter(d => {
    const v = vehicleOfDriver(s, d);
    return d.active && v?.status === 'ACTIVE' && expiryState(s,d.licenceExpiry) !== 'expired' &&
      expiryState(s,v.roadtaxExpiry) !== 'expired' && !busy.has(d.id);
  });
}
