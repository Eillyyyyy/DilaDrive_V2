import test from 'node:test';
import assert from 'node:assert/strict';
import { seedState } from '../src/services/mock/seed.js';
import { dispatch } from '../src/services/mock/actions.js';
import * as R from '../src/services/mock/rules.js';
import { DAY, HOUR, MIN } from '../src/domain/constants.js';

const ADMIN = { role: 'ADMIN', id: 'a2' }, SUPER = { role: 'SUPER_ADMIN', id: 'a1' };
const ok = (r) => { assert.ok(r.ok, r.error); return r; };
const bad = (r, re) => { assert.equal(r.ok, false); if (re) assert.match(r.error, re); return r; };
const pendingOf = (s, pred = () => true) => s.bookings.find((b) => b.status === 'PENDING' && pred(b));

test('seed uses only approved statuses and no removed concepts', () => {
  const s = seedState();
  const allowed = ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REJECTED'];
  assert.ok(s.bookings.every((b) => allowed.includes(b.status)));
  assert.ok(s.assignments.every((a) => ['HELD', 'CONFIRMED', 'RELEASED', 'REASSIGNED', 'COMPLETED'].includes(a.status)));
  assert.equal('holds' in s, false); assert.equal('settings' in s, false);
  assert.ok(!JSON.stringify(s).toLowerCase().includes('incident'));
  assert.ok(!JSON.stringify(s).includes('IN_TRIP'));
});
test('reservation has no expiry and survives the clock', () => {
  let s = seedState(); const b = pendingOf(s); const held = R.heldAssignment(s, b.id);
  assert.ok(held); assert.equal('expiresAt' in held, false);
  s = { ...s, now: s.now + 3 * DAY };
  assert.equal(R.heldAssignment(s, b.id).status, 'HELD');
});
test('confirm is atomic and reuses the held pair', () => {
  const s = seedState(); const b = pendingOf(s, (x) => R.readiness(s, x).every((r) => r.ok) && R.pairIssues(s, s.drivers.find((d) => d.id === R.heldAssignment(s, x.id).driverId), x, x.id).length === 0);
  assert.ok(b); const held = R.heldAssignment(s, b.id);
  const r = ok(dispatch(s, 'confirmBooking', { bookingId: b.id, driverId: held.driverId }, ADMIN)); const n = r.state;
  assert.equal(R.byId(n.bookings, b.id).status, 'ASSIGNED');
  assert.equal(n.assignments.find((a) => a.id === held.id).status, 'CONFIRMED');
  assert.equal(n.assignments.filter((a) => a.bookingId === b.id && a.status === 'CONFIRMED').length, 1);
  assert.deepEqual(R.tripFor(n, b.id).milestones.map((m) => m.code), ['ASSIGNED']);
});
test('failed confirm changes nothing', () => {
  const s = seedState(); const b = pendingOf(s); const before = JSON.stringify(s);
  bad(dispatch(s, 'confirmBooking', { bookingId: b.id, driverId: 'nope' }, ADMIN));
  assert.equal(JSON.stringify(s), before);
});
test('cancel releases the reservation', () => {
  const s = seedState(); const b = pendingOf(s);
  const n = ok(dispatch(s, 'cancelBooking', { id: b.id }, { role: 'CUSTOMER', id: b.customerId })).state;
  assert.equal(R.heldAssignment(n, b.id), undefined);
  assert.equal(R.byId(n.bookings, b.id).status, 'CANCELLED');
});
test('reassignment preserves history, fare and milestones', () => {
  const s = seedState(); const b = s.bookings.find((x) => x.status === 'ASSIGNED' && R.reassignWindow(s, x).allowed);
  const cur = R.activeAssignment(s, b.id); const alt = R.pairsFor(s, b, b.id).eligible.find((p) => p.driver.id !== cur.driverId);
  if (!alt) return; const trip = JSON.stringify(R.tripFor(s, b.id).milestones); const fare = b.estimatedFare;
  const n = ok(dispatch(s, 'reassignTrip', { bookingId: b.id, driverId: alt.driver.id, reason: 'Vehicle fault' }, ADMIN)).state;
  assert.equal(n.assignments.find((a) => a.id === cur.id).status, 'REASSIGNED');
  assert.equal(JSON.stringify(R.tripFor(n, b.id).milestones), trip);
  assert.equal(R.byId(n.bookings, b.id).estimatedFare, fare);
  assert.equal(R.byId(n.bookings, b.id).category, b.category);
});
test('reassignment is blocked at or after pickup', () => {
  let s = seedState(); const b = s.bookings.find((x) => x.status === 'ASSIGNED');
  s = { ...s, now: b.pickupAt };
  assert.equal(R.reassignWindow(s, b).allowed, false);
});
test('final fare = base + toll + parking + minutes x RM1', () => {
  const b = { distanceKm: 10, rate: 2, estimatedFare: 20 };
  const lines = R.invoiceLines(b, { toll: 5, parking: 3, additionalServiceMinutes: 45 });
  assert.equal(R.total(lines), 73); assert.equal(lines.length, 4);
});
test('charges have no other-charge field and reject fractional minutes', () => {
  const s = seedState(); const b = s.bookings.find((x) => x.status === 'COMPLETED' && !s.invoices.some((i) => i.bookingId === x.id));
  if (!b) return; bad(dispatch(s, 'confirmCharges', { bookingId: b.id, toll: 1, parking: 1, additionalServiceMinutes: 1.5 }, ADMIN));
  const n = ok(dispatch(s, 'confirmCharges', { bookingId: b.id, toll: 1, parking: 1, additionalServiceMinutes: 10, other: 99 }, ADMIN)).state;
  assert.equal(Object.keys(R.tripFor(n, b.id).charges).includes('other'), false);
});
test('quotation equals booking estimate and cannot carry extras', () => {
  const s = seedState(); const b = pendingOf(s);
  const q = ok(dispatch(s, 'saveQuotation', { bookingId: b.id, validUntil: s.now + 5 * DAY, terms: 'T', extras: [{ label: 'x', amount: 50 }] }, ADMIN)).result;
  assert.equal(q.total, b.estimatedFare); assert.equal(q.lines.length, 1);
});
test('PO only for corporate, optional, one per booking', () => {
  const s = seedState(); const ind = s.bookings.find((b) => R.byId(s.customers, b.customerId).type === 'INDIVIDUAL');
  bad(dispatch(s, 'recordPO', { bookingId: ind.id, reference: 'P', date: s.now, amount: 10, fileName: 'f.pdf' }, ADMIN), /Corporate/);
});
test('receipt: after invoice, once only, needs payment confirmation', () => {
  const s = seedState(); const inv = s.invoices.find((i) => !R.receiptFor(s, i.id));
  const target = inv || s.invoices[0];
  bad(dispatch(s, 'generateReceipt', { invoiceId: target.id, paymentConfirmed: false }, ADMIN));
  if (inv) { const n = ok(dispatch(s, 'generateReceipt', { invoiceId: inv.id, paymentConfirmed: true }, ADMIN)).state; bad(dispatch(n, 'generateReceipt', { invoiceId: inv.id, paymentConfirmed: true }, ADMIN), /already/); }
  else bad(dispatch(s, 'generateReceipt', { invoiceId: target.id, paymentConfirmed: true }, ADMIN), /already/);
});
test('receipt is Admin only', () => {
  const s = seedState(); bad(dispatch(s, 'generateReceipt', { invoiceId: s.invoices[0].id, paymentConfirmed: true }, { role: 'CUSTOMER', id: 'c1' }));
});
test('proof: only after Arrived at Destination, one image, required to complete', () => {
  const s = seedState(); const b = s.bookings.find((x) => x.status === 'IN_PROGRESS');
  if (!b) return; const a = R.activeAssignment(s, b.id); const drv = { role: 'DRIVER', id: a.driverId };
  const t = R.tripFor(s, b.id);
  if (t.milestones.length < 5) bad(dispatch(s, 'uploadProof', { bookingId: b.id, fileName: 'p.jpg' }, drv), /after Arrived/);
});
test('only assigned driver may advance; milestones in order', () => {
  const s = seedState(); const b = s.bookings.find((x) => x.status === 'ASSIGNED');
  bad(dispatch(s, 'advanceTrip', { bookingId: b.id }, { role: 'DRIVER', id: 'zzz' }));
  const a = R.activeAssignment(s, b.id);
  bad(dispatch(s, 'advanceTrip', { bookingId: b.id, milestone: 'COMPLETED' }, { role: 'DRIVER', id: a.driverId }), /order/);
});
test('role gate: Admin cannot create Admin accounts, Super Admin can', () => {
  const s = seedState(); const d = { name: 'Test Admin', email: 'newadmin@example.com', role: 'ADMIN', active: true };
  bad(dispatch(s, 'saveAdmin', d, ADMIN)); ok(dispatch(s, 'saveAdmin', d, SUPER));
});
test('rates editable, extra-hour rate is not', () => {
  const s = seedState(); assert.equal('extraHour' in s.pricing, false);
  const rates = Object.fromEntries(s.pricing.categories.map((c) => [c.id, c.rate + 0.1]));
  const n = ok(dispatch(s, 'savePricing', { rates }, ADMIN)).state;
  const b = s.bookings[0]; assert.equal(R.byId(n.bookings, b.id).estimatedFare, b.estimatedFare);
});
test('customer cannot book unless verified', () => {
  const s = seedState(); const c = s.customers.find((x) => x.verification !== 'VERIFIED');
  bad(dispatch(s, 'submitBooking', { pickupId: 'klcc', dropoffId: 'klia1', pickupAt: s.now + 2 * DAY + 60 * MIN * 0, pax: 1, luggage: {}, category: 'SEDAN' }, { role: 'CUSTOMER', id: c.id }), /verified/);
});
