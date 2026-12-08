// MOCK ONLY. Stands in for the Spring Boot services, which are authoritative.
import { MIN, DAY, TZ_OFFSET, LUGGAGE_UNITS, CATEGORY_ORDER, REASSIGN_WINDOW_MIN, EXTRA_RATE_PER_MINUTE, EXPIRY_WARNING_DAYS } from '../../domain/constants.js';

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const dayStart = (ts) => Math.floor((ts + TZ_OFFSET) / DAY) * DAY - TZ_OFFSET;
export const byId = (list, id) => list.find((x) => x.id === id);
export const luggageUnits = (l) => Object.entries(LUGGAGE_UNITS).reduce((s, [k, u]) => s + (Number(l?.[k]) || 0) * u, 0);
export const categoryOf = (s, id) => byId(s.pricing.categories, id);
export const baseFare = (distance, rate) => round2(distance * rate);

export function windowOf(s, b) {
  let end = b.pickupAt + b.durationMinutes * MIN;
  if (b.status === 'IN_PROGRESS') end = Math.max(end, s.now);
  return [b.pickupAt, end];
}
export const overlaps = (a, b) => a[0] < b[1] && b[0] < a[1];

const lastOf = (s, bookingId, statuses) => [...s.assignments].reverse().find((a) => a.bookingId === bookingId && statuses.includes(a.status));
export const heldAssignment = (s, bookingId) => lastOf(s, bookingId, ['HELD']);
export const activeAssignment = (s, bookingId) => lastOf(s, bookingId, ['CONFIRMED']);
export const latestAssignment = (s, bookingId) => lastOf(s, bookingId, ['CONFIRMED', 'COMPLETED']);
export const tripFor = (s, bookingId) => s.trips.find((t) => t.bookingId === bookingId);

/** Reservations (HELD) and confirmed work that occupy a Driver and Vehicle. */
export function commitments(s, excludeBookingId) {
  const out = [];
  for (const a of s.assignments) {
    if (a.bookingId === excludeBookingId) continue;
    const b = byId(s.bookings, a.bookingId);
    const live = (a.status === 'HELD' && b.status === 'PENDING') || (a.status === 'CONFIRMED' && ['ASSIGNED', 'IN_PROGRESS'].includes(b.status));
    if (live) out.push({ status: a.status, booking: b, driverId: a.driverId, vehicleId: a.vehicleId });
  }
  return out;
}
export const vehicleOfDriver = (s, d) => (d?.vehicleId ? byId(s.vehicles, d.vehicleId) : null);
export const driverOfVehicle = (s, vehicleId) => s.drivers.find((d) => d.vehicleId === vehicleId) || null;
export const expiryState = (s, ts) => (dayStart(ts) < dayStart(s.now) ? 'expired' : ts - s.now <= EXPIRY_WARNING_DAYS * DAY ? 'soon' : 'valid');
const validOn = (expiry, when) => dayStart(expiry) >= dayStart(when);

/** Every reason a pair cannot serve a request. An empty array means assignable. */
export function pairIssues(s, driver, req, excludeBookingId) {
  const v = vehicleOfDriver(s, driver), out = [];
  if (!driver.active) out.push('Driver account is inactive');
  if (!v) return [...out, 'No associated vehicle'];
  if (!validOn(driver.licenceExpiry, req.pickupAt)) out.push('Driving licence expired on pickup date');
  if (v.status !== 'ACTIVE') out.push(`Vehicle is ${v.status === 'MAINTENANCE' ? 'under maintenance' : 'inactive'}`);
  if (!validOn(v.roadtaxExpiry, req.pickupAt)) out.push('Roadtax expired on pickup date');
  if (v.category !== req.category) out.push('Different vehicle category');
  if (v.pax < req.pax) out.push(`Seats ${v.pax}, needs ${req.pax}`);
  if (v.luggage < luggageUnits(req.luggage)) out.push('Not enough luggage space');
  const win = windowOf(s, { ...req, status: 'PENDING' });
  for (const c of commitments(s, excludeBookingId)) {
    if ((c.driverId === driver.id || c.vehicleId === v.id) && overlaps(win, windowOf(s, c.booking)))
      out.push(`${c.status === 'HELD' ? 'Held for' : 'Assigned to'} ${c.booking.ref} in an overlapping period`);
  }
  return out;
}
export function pairsFor(s, req, excludeBookingId) {
  const all = s.drivers.map((driver) => ({ driver, vehicle: vehicleOfDriver(s, driver), issues: pairIssues(s, driver, req, excludeBookingId) }));
  const load = (p) => commitments(s).filter((c) => c.driverId === p.driver.id).length;
  const eligible = all.filter((p) => !p.issues.length).sort((a, b) => a.vehicle.pax - b.vehicle.pax || load(a) - load(b) || a.driver.name.localeCompare(b.driver.name));
  return { eligible, unavailable: all.filter((p) => p.issues.length && p.vehicle?.category === req.category) };
}
/** All approved categories in size order. The smallest available one is recommended. */
export function categoryOptions(s, req, excludeBookingId) {
  let recommended = false;
  return CATEGORY_ORDER.map((id) => {
    const c = categoryOf(s, id);
    const fits = req.pax <= c.maxPax;
    const available = c.rate > 0 && (fits && req.pickupAt > 0 && req.distanceKm > 0 && pairsFor(s, { ...req, category: id }, excludeBookingId).eligible.length > 0);
    const first = available && !recommended;
    if (first) recommended = true;
    return { ...c, available, recommended: first, fare: baseFare(req.distanceKm, c.rate), reason: available ? '' : !c.rate ? 'Category pricing is unconfigured' : fits ? 'Not available for this load and time' : `Up to ${c.maxPax} passengers` };
  });
}

export const quoteState = (s, q) => (q.status === 'ISSUED' && q.validUntil < s.now ? 'EXPIRED' : q.status);
export const quotesFor = (s, bookingId) => s.quotations.filter((q) => q.bookingId === bookingId);
export const openQuote = (s, bookingId) => quotesFor(s, bookingId).find((q) => ['DRAFT', 'ISSUED', 'APPROVED'].includes(quoteState(s, q)));
export const approvedQuote = (s, bookingId) => quotesFor(s, bookingId).find((q) => q.status === 'APPROVED');
export const poFor = (s, bookingId) => s.purchaseOrders.find((p) => p.bookingId === bookingId);
export const receiptFor = (s, invoiceId) => s.receipts.find((r) => r.invoiceId === invoiceId);

/** What must be true before the single confirm operation. */
export function readiness(s, b) {
  const cust = byId(s.customers, b.customerId);
  const list = [
    { key: 'pending', ok: b.status === 'PENDING', label: 'Booking is Pending' },
    { key: 'customer', ok: cust.verification === 'VERIFIED' && cust.active, label: 'Customer is verified and active' },
    { key: 'time', ok: b.pickupAt > s.now, label: 'Pickup time is still in the future' },
  ];
  if (b.quotationRequested) list.push({ key: 'quote', ok: !!approvedQuote(s, b.id), label: 'Requested quotation is approved' });
  if (b.poRequested) list.push({ key: 'po', ok: !!poFor(s, b.id), label: 'Requested Purchase Order is recorded' });
  return list;
}
export const isOverdue = (s, b) => ['PENDING', 'ASSIGNED'].includes(b.status) && b.pickupAt <= s.now;
export function reassignWindow(s, b) {
  const remaining = b.pickupAt - s.now, minutes = Math.floor(remaining / MIN);
  if (!['ASSIGNED', 'IN_PROGRESS'].includes(b.status)) return { allowed: false, minutes, reason: 'Only a confirmed assignment can be reassigned.' };
  if (remaining <= 0) return { allowed: false, minutes, reason: 'The scheduled pickup time has been reached. Reassignment is prohibited.' };
  return { allowed: true, minutes, emergency: remaining < REASSIGN_WINDOW_MIN * MIN };
}
/** Final fare: persisted base fare, actual toll, actual parking, additional minutes at RM1. */
export function invoiceLines(b, c) {
  const lines = [{ label: `Base fare (${b.distanceKm.toFixed(2)} km × RM ${b.rate.toFixed(2)})`, amount: b.estimatedFare }];
  if (c.toll > 0) lines.push({ label: 'Toll', amount: round2(c.toll) });
  if (c.parking > 0) lines.push({ label: 'Parking', amount: round2(c.parking) });
  if (c.additionalServiceMinutes > 0) lines.push({ label: `Additional service time (${c.additionalServiceMinutes} min × RM ${EXTRA_RATE_PER_MINUTE.toFixed(2)})`, amount: round2(c.additionalServiceMinutes * EXTRA_RATE_PER_MINUTE) });
  return lines;
}
export const total = (lines) => round2(lines.reduce((s, l) => s + l.amount, 0));

export function availableDriversNow(s) {
  const busy = commitments(s).filter((c) => overlaps([s.now, s.now + 1], windowOf(s, c.booking)));
  return s.drivers.filter((d) => {
    const v = vehicleOfDriver(s, d);
    return d.active && v && v.status === 'ACTIVE' && validOn(d.licenceExpiry, s.now) && validOn(v.roadtaxExpiry, s.now) && !busy.some((c) => c.driverId === d.id || c.vehicleId === v.id);
  });
}
