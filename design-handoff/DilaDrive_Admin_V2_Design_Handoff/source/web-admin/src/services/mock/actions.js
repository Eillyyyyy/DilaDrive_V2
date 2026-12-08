// MOCK ONLY. Every change goes through dispatch(): validate, apply to a copy, commit all or nothing.
import { MIN, VEHICLE_STATUS, MILESTONES, MILESTONE_LABELS, CATEGORY_ORDER, COMPANY, SLOT_MINUTES } from '../../domain/constants.js';
import { placeById, isAirportTransfer, estimateRoute } from './places.js';
import * as R from './rules.js';

export class RuleError extends Error {
  constructor(message, fields) { super(message); this.name = 'RuleError'; this.fields = fields; }
}
const fail = (m, f) => { throw new RuleError(m, f); };
const need = (cond, m) => { if (!cond) fail(m); };
const check = (errors) => { if (Object.keys(errors).length) fail('Check the highlighted fields.', errors); };
const text = (v) => String(v ?? '').trim();
const nextId = (s, p) => `${p}${++s.seq}`;
const number = (s, key, prefix) => `${prefix}-2026-${String(++s.counters[key]).padStart(4, '0')}`;
const find = (list, id, label) => R.byId(list, id) || fail(`${label} not found.`);

function notify(s, to, type, title, desc, target) {
  s.notifications.unshift({ id: nextId(s, 'n'), to, type, title, desc, at: s.now, readBy: [], target });
}
const toAdmins = (s, ...a) => notify(s, { role: 'ADMIN' }, ...a);
const toCustomer = (s, id, ...a) => notify(s, { role: 'CUSTOMER', id }, ...a);
const toDriver = (s, id, ...a) => notify(s, { role: 'DRIVER', id }, ...a);
const log = (b, s, event) => b.history.push({ at: s.now, event });

function emailTaken(s, email, ownId) {
  const e = email.toLowerCase();
  return [...s.admins, ...s.customers, ...s.drivers].some((x) => x.id !== ownId && x.email.toLowerCase() === e);
}
function checkPerson(s, d, errors, ownId) {
  if (text(d.name).length < 3) errors.name = 'Enter the full name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(d.email))) errors.email = 'Enter a valid email address.';
  else if (emailTaken(s, text(d.email), ownId)) errors.email = 'This email is already used by another account.';
}
const checkPhone = (v, errors, key = 'phone') => { if (!/^[0-9+\-\s]{9,16}$/.test(text(v))) errors[key] = 'Enter a valid phone number.'; };

function writeVehicle(s, id, d) {
  const errors = {}, plate = text(d.plate).toUpperCase(), cat = R.categoryOf(s, d.category);
  if (!plate) errors.plate = 'Enter the registration number.';
  else if (s.vehicles.some((v) => v.id !== id && v.plate.replace(/\s/g, '') === plate.replace(/\s/g, ''))) errors.plate = 'This registration number already exists.';
  if (!text(d.brand)) errors.brand = 'Enter the brand.';
  if (!text(d.model)) errors.model = 'Enter the model.';
  if (!cat) errors.category = 'Select a category.';
  const pax = Number(d.pax), luggage = Number(d.luggage);
  if (!Number.isInteger(pax) || pax < 1) errors.pax = 'Enter a whole number of passengers.';
  else if (cat && pax > cat.maxPax) errors.pax = `${cat.name} allows at most ${cat.maxPax} passengers.`;
  if (!Number.isInteger(luggage) || luggage < 0) errors.luggage = 'Enter a whole number, 0 or more.';
  if (!text(d.roadtaxFile)) errors.roadtaxFile = 'Attach the roadtax image.';
  if (!d.roadtaxExpiry) errors.roadtaxExpiry = 'Select the roadtax expiry date.';
  if (!VEHICLE_STATUS[d.status]) errors.status = 'Select a status.';
  check(errors);
  const rec = { plate, brand: text(d.brand), model: text(d.model), category: d.category, pax, luggage, roadtaxFile: d.roadtaxFile, roadtaxExpiry: d.roadtaxExpiry, status: d.status };
  if (id) return Object.assign(find(s.vehicles, id, 'Vehicle'), rec);
  const v = { id: nextId(s, 'v'), ...rec };
  s.vehicles.push(v);
  return v;
}
function linkDriver(s, driver, vehicleId) {
  if (!vehicleId) { driver.vehicleId = null; return; }
  find(s.vehicles, vehicleId, 'Vehicle');
  const other = R.driverOfVehicle(s, vehicleId);
  if (other && other.id !== driver.id) fail(`That vehicle is already associated with ${other.name}. Remove that link first.`, { vehicleId: 'Already associated with another driver.' });
  driver.vehicleId = vehicleId;
}

/* ---------- booking helpers ---------- */
function bookingRequest(s, d) {
  const errors = {};
  if (!placeById(d.pickupId)) errors.pickupId = 'Select a pickup location from search or the map.';
  if (!placeById(d.dropoffId)) errors.dropoffId = 'Select a drop-off location from search or the map.';
  else if (d.pickupId === d.dropoffId) errors.dropoffId = 'Drop-off must differ from pickup.';
  if (!d.pickupAt) errors.pickupAt = 'Select a pickup date and time.';
  else if ((d.pickupAt / MIN) % SLOT_MINUTES !== 0) errors.pickupAt = 'Use a 30-minute time slot.';
  else if (d.pickupAt <= s.now) errors.pickupAt = 'Past dates and time slots are not allowed.';
  const pax = Number(d.pax);
  if (!Number.isInteger(pax) || pax < 1) errors.pax = 'Enter at least 1 passenger.';
  const luggage = {};
  for (const k of ['small', 'medium', 'large']) {
    luggage[k] = Number(d.luggage?.[k] || 0);
    if (!Number.isInteger(luggage[k]) || luggage[k] < 0) errors.luggage = 'Luggage counts must be 0 or more.';
  }
  check(errors);
  return { pickupId: d.pickupId, dropoffId: d.dropoffId, pickupAt: d.pickupAt, pax, luggage, special: text(d.special),
    flight: isAirportTransfer(d.pickupId, d.dropoffId) ? { number: text(d.flight?.number), time: text(d.flight?.time) } : null,
    category: d.category, ...estimateRoute(d.pickupId, d.dropoffId) };
}
function priced(s, req) {
  const cat = R.categoryOf(s, req.category) || fail('Select a vehicle category.');
  need(cat.rate > 0, 'Category pricing is unconfigured.');
  return { rate: cat.rate, estimatedFare: R.baseFare(req.distanceKm, cat.rate) };
}
function newAssignment(s, bookingId, driver, status, extra = {}) {
  const a = { id: nextId(s, 'as'), bookingId, driverId: driver.id, vehicleId: driver.vehicleId, status, createdAt: s.now, ...extra };
  s.assignments.push(a);
  return a;
}
/** Temporary reservation. It has no expiry. */
function reserve(s, booking, preferredDriverId) {
  const { eligible } = R.pairsFor(s, booking, booking.id);
  if (!eligible.length) fail('No suitable Driver and Vehicle is available in this category. Change the pickup date or time.');
  const pair = eligible.find((p) => p.driver.id === preferredDriverId) || eligible[0];
  return newAssignment(s, booking.id, pair.driver, 'HELD');
}
function release(s, bookingId, reason) {
  s.assignments.filter((a) => a.bookingId === bookingId && a.status === 'HELD').forEach((a) => Object.assign(a, { status: 'RELEASED', endedAt: s.now, reason }));
}
function ownBooking(s, actor, id) {
  const b = find(s.bookings, id, 'Booking');
  need(b.customerId === actor.id, 'This booking belongs to another Customer.');
  return b;
}
function driverTrip(s, actor, bookingId) {
  const b = find(s.bookings, bookingId, 'Booking');
  const a = R.activeAssignment(s, bookingId);
  need(a && a.driverId === actor.id, 'Only the assigned Driver can update this trip.');
  need(['ASSIGNED', 'IN_PROGRESS'].includes(b.status), 'This trip is no longer active.');
  need(R.byId(s.drivers, actor.id).active, 'This Driver account is inactive.');
  return { b, a, trip: R.tripFor(s, bookingId), driver: R.byId(s.drivers, actor.id) };
}

/* ---------- actions: [allowed roles, handler] ---------- */
const ADMIN = ['ADMIN', 'SUPER_ADMIN'];
const ACTIONS = {
  registerCustomer: [['GUEST'], (s, d) => {
    const errors = {}; checkPerson(s, d, errors); checkPhone(d.phone, errors);
    const corp = d.type === 'CORPORATE';
    if (!['INDIVIDUAL', 'CORPORATE'].includes(d.type)) errors.type = 'Select an account type.';
    if (corp) for (const [k, l] of [['name', 'company name'], ['address', 'company address'], ['contact', 'contact person']]) if (!text(d.company?.[k])) errors[`company_${k}`] = `Enter the ${l}.`;
    check(errors);
    const c = { id: nextId(s, 'c'), type: d.type, name: text(d.name), email: text(d.email), phone: text(d.phone), company: corp ? { ...d.company } : null, verification: 'PENDING', rejectionReason: '', active: true, registeredAt: s.now };
    s.customers.push(c);
    toAdmins(s, 'REGISTRATION', 'New customer registration', `${corp ? c.company.name : c.name} is waiting for verification.`, `customer-${c.id}`);
    return c;
  }],
  updateCustomerProfile: [['CUSTOMER', ...ADMIN], (s, d, actor) => {
    const c = find(s.customers, actor.role === 'CUSTOMER' ? actor.id : d.id, 'Customer'), errors = {};
    if (!text(d.name)) errors.name = 'Enter the full name.';
    if (text(d.phone).length > 30) errors.phone = 'Use at most 30 characters.';
    if (c.type === 'CORPORATE') for (const [k, label] of [['name', 'company name'], ['address', 'company address'], ['contact', 'contact person']]) if (!text(d.company?.[k])) errors['company_' + k] = 'Enter the ' + label + '.';
    check(errors);
    Object.assign(c, { name: text(d.name), phone: text(d.phone) });
    if (c.type === 'CORPORATE') c.company = Object.fromEntries(['name', 'address', 'contact', 'regNo'].map((k) => [k, text(d.company[k])]));
    return c;
  }],
  updateDriverProfile: [['DRIVER'], (s, d, actor) => {
    const x = find(s.drivers, actor.id, 'Driver'), errors = {};
    if (text(d.name).length < 3) errors.name = 'Enter the full name.';
    checkPhone(d.phone, errors);
    if (!text(d.licenceNumber)) errors.licenceNumber = 'Enter the licence number.';
    if (!d.licenceExpiry) errors.licenceExpiry = 'Select the licence expiry date.';
    if (!text(d.licenceFile)) errors.licenceFile = 'Attach the driving licence image.';
    check(errors);
    Object.assign(x, { name: text(d.name), phone: text(d.phone), licenceNumber: text(d.licenceNumber), licenceExpiry: d.licenceExpiry, licenceFile: d.licenceFile });
    return x;
  }],
  verifyCustomer: [ADMIN, (s, { id }) => {
    const c = find(s.customers, id, 'Customer');
    need(c.verification === 'PENDING', 'Only a Pending account can be approved.');
    Object.assign(c, { verification: 'VERIFIED', rejectionReason: '', reviewedAt: s.now });
    toCustomer(s, id, 'VERIFICATION', 'Account verified', 'You can now create bookings.', 'account');
    return c;
  }],
  rejectCustomer: [ADMIN, (s, { id, reason }) => {
    const c = find(s.customers, id, 'Customer');
    need(c.verification === 'PENDING', 'Only a Pending account can be rejected.');
    check(text(reason) ? {} : { reason: 'Give a reason for the rejection.' });
    Object.assign(c, { verification: 'REJECTED', rejectionReason: text(reason), reviewedAt: s.now });
    toCustomer(s, id, 'VERIFICATION', 'Account verification rejected', text(reason), 'account');
    return c;
  }],
  setCustomerActive: [ADMIN, (s, { id, active }) => { find(s.customers, id, 'Customer').active = !!active; }],

  saveDriver: [ADMIN, (s, d) => {
    const existing = d.id ? find(s.drivers, d.id, 'Driver') : null;
    const errors = {}; checkPerson(s, d, errors, d.id); checkPhone(d.phone, errors);
    if (!/^\d{6}-\d{2}-\d{4}$/.test(text(d.ic))) errors.ic = 'Use the format 000000-00-0000.';
    else if (s.drivers.some((x) => x.id !== d.id && x.ic === text(d.ic))) errors.ic = 'This IC number belongs to another driver.';
    if (!text(d.icFile)) errors.icFile = 'Attach the IC image.';
    if (!text(d.licenceFile)) errors.licenceFile = 'Attach the driving licence image.';
    if (!d.licenceExpiry) errors.licenceExpiry = 'Select the licence expiry date.';
    if (!text(d.licenceNumber)) errors.licenceNumber = 'Enter the licence number.';
    check(errors);
    const rec = { name: text(d.name), email: text(d.email), phone: text(d.phone), ic: text(d.ic), licenceNumber: text(d.licenceNumber), icFile: d.icFile, licenceFile: d.licenceFile, licenceExpiry: d.licenceExpiry, active: d.active !== false };
    const driver = existing ? Object.assign(existing, rec) : { id: nextId(s, 'd'), vehicleId: null, createdAt: s.now, ...rec };
    if (!existing) s.drivers.push(driver);
    if (d.vehicleMode === 'new') linkDriver(s, driver, writeVehicle(s, null, d.newVehicle).id);
    else if (d.vehicleMode === 'existing') { check(d.vehicleId ? {} : { vehicleId: 'Select a vehicle.' }); linkDriver(s, driver, d.vehicleId); }
    else if (d.vehicleMode === 'none') driver.vehicleId = null;
    return driver;
  }],
  setDriverActive: [ADMIN, (s, { id, active }) => {
    find(s.drivers, id, 'Driver').active = !!active;
  }],
  saveVehicle: [ADMIN, (s, d) => {
    const v = writeVehicle(s, d.id, d);
    if (d.driverId !== undefined) {
      const current = R.driverOfVehicle(s, v.id);
      if (current && current.id !== d.driverId) current.vehicleId = null;
      if (d.driverId) {
        const driver = find(s.drivers, d.driverId, 'Driver');
        need(!driver.vehicleId || driver.vehicleId === v.id, `${driver.name} already has an active vehicle. Remove that link first.`);
        linkDriver(s, driver, v.id);
      }
    }
    return v;
  }],

  saveAdmin: [['SUPER_ADMIN'], (s, d, actor) => {
    const errors = {}; checkPerson(s, d, errors, d.id);
    if (!['ADMIN', 'SUPER_ADMIN'].includes(d.role)) errors.role = 'Select a role.';
    check(errors);
    const rec = { name: text(d.name), email: text(d.email), role: d.role, phone: text(d.phone), active: d.active !== false };
    const a = d.id ? Object.assign(find(s.admins, d.id, 'Admin'), rec) : { id: nextId(s, 'a'), ...rec };
    if (!d.id) s.admins.push(a);
    return a;
  }],

  submitBooking: [['CUSTOMER'], (s, d, actor) => {
    const c = find(s.customers, actor.id, 'Customer');
    need(c.active, 'This account is inactive.');
    need(c.verification === 'VERIFIED', 'Only verified Customers can create bookings.');
    need(!d.poRequested || c.type === 'CORPORATE', 'Purchase Orders are only for Corporate Customers.');
    const req = bookingRequest(s, d), price = priced(s, req);
    const b = { id: nextId(s, 'b'), ref: number(s, 'booking', 'BK'), customerId: c.id, ...req, ...price, status: 'PENDING', createdAt: s.now, history: [],
      quotationRequested: !!d.quotationRequested, poRequested: !!d.poRequested };
    s.bookings.push(b);
    reserve(s, b);
    log(b, s, 'Submitted by Customer. Driver and Vehicle reserved.');
    toAdmins(s, 'BOOKING', 'New booking', `${b.ref} from ${c.company?.name || c.name} is Pending.`, `booking-${b.id}`);
    return b;
  }],
  updateBooking: [['CUSTOMER'], (s, d, actor) => {
    const b = ownBooking(s, actor, d.id);
    need(b.status === 'PENDING', 'Only Pending bookings can be updated.');
    const req = bookingRequest(s, { ...b, ...d }), price = priced(s, req), previous = R.heldAssignment(s, b.id)?.driverId;
    need(!R.quotesFor(s, b.id).length && !R.poFor(s, b.id), 'Existing documents require a revision workflow. Contact Fadilah Transportation.');
    release(s, b.id, 'Booking updated');
    Object.assign(b, req, price);
    reserve(s, b, previous);
    log(b, s, 'Updated by Customer. Fare recalculated and reservation replaced.');
    toAdmins(s, 'BOOKING', 'Booking updated', `${b.ref} was changed by the Customer.`, `booking-${b.id}`);
    return b;
  }],
  cancelBooking: [['CUSTOMER'], (s, { id }, actor) => {
    const b = ownBooking(s, actor, id);
    need(b.status === 'PENDING', 'Only Pending bookings can be cancelled.');
    b.status = 'CANCELLED';
    release(s, id, 'Cancelled by Customer');
    log(b, s, 'Cancelled by Customer. Reservation released.');
    toAdmins(s, 'BOOKING', 'Booking cancelled', `${b.ref} was cancelled and its reservation released.`, `booking-${id}`);
    return b;
  }],
  rejectBooking: [ADMIN, (s, { id, reason }) => {
    const b = find(s.bookings, id, 'Booking');
    need(b.status === 'PENDING', 'Only Pending bookings can be rejected.');
    check(text(reason) ? {} : { reason: 'Give a reason for the rejection.' });
    Object.assign(b, { status: 'REJECTED', reason: text(reason) });
    release(s, id, 'Booking rejected');
    log(b, s, `Rejected: ${b.reason}`);
    toCustomer(s, b.customerId, 'BOOKING', 'Booking rejected', `${b.ref}: ${b.reason}`, `booking-${id}`);
  }],
  /** Verification and assignment in one operation. */
  confirmBooking: [ADMIN, (s, { bookingId, driverId }, actor) => {
    const b = find(s.bookings, bookingId, 'Booking');
    const failed = R.readiness(s, b).find((r) => !r.ok);
    need(!failed, `Cannot confirm. Requirement not met: ${failed?.label}.`);
    need(!R.activeAssignment(s, bookingId), 'This booking already has a confirmed assignment.');
    const driver = find(s.drivers, driverId, 'Driver');
    const issues = R.pairIssues(s, driver, b, bookingId);
    need(!issues.length, `This pair is not assignable: ${issues[0]}.`);
    const held = R.heldAssignment(s, bookingId), stamp = { confirmedAt: s.now, confirmedBy: actor.id };
    if (held && held.driverId === driverId && held.vehicleId === driver.vehicleId) Object.assign(held, { status: 'CONFIRMED', ...stamp });
    else { release(s, bookingId, 'Admin confirmed another eligible pair'); newAssignment(s, bookingId, driver, 'CONFIRMED', stamp); }
    s.trips.push({ bookingId, milestones: [{ code: 'ASSIGNED', at: s.now }], proof: null, charges: null });
    b.status = 'ASSIGNED';
    const plate = R.byId(s.vehicles, driver.vehicleId).plate;
    log(b, s, `Verified and assigned to ${driver.name} (${plate}).`);
    toCustomer(s, b.customerId, 'ASSIGNMENT', 'Booking confirmed', `${b.ref}: ${driver.name}, ${plate}.`, `booking-${bookingId}`);
    toDriver(s, driverId, 'ASSIGNMENT', 'New trip assigned', `${b.ref} has been added to your trips.`, `trip-${bookingId}`);
    toAdmins(s, 'ASSIGNMENT', 'Assignment confirmed', `${b.ref} assigned to ${driver.name}.`, `booking-${bookingId}`);
  }],
  /** Booking, fare snapshot and trip milestones are left exactly as they are. */
  reassignTrip: [ADMIN, (s, { bookingId, driverId, reason }, actor) => {
    const b = find(s.bookings, bookingId, 'Booking');
    const w = R.reassignWindow(s, b);
    need(w.allowed, w.reason);
    const current = R.activeAssignment(s, bookingId) || fail('No confirmed assignment.');
    check({ ...(!driverId && { driverId: 'Select a replacement.' }), ...(w.emergency && !text(reason) && { reason: 'An emergency reason is required.' }) });
    need(driverId !== current.driverId, 'Select a different Driver and Vehicle pair.');
    const driver = find(s.drivers, driverId, 'Driver');
    const issues = R.pairIssues(s, driver, b, bookingId);
    need(!issues.length, `This pair is not assignable: ${issues[0]}.`);
    Object.assign(current, { status: 'REASSIGNED', endedAt: s.now, reason: text(reason), emergency: w.emergency });
    newAssignment(s, bookingId, driver, 'CONFIRMED', { confirmedAt: s.now, confirmedBy: actor.id });
    log(b, s, `${w.emergency ? 'Emergency reassignment' : 'Reassigned'} to ${driver.name}.`);
    toDriver(s, current.driverId, 'REASSIGNMENT', 'Trip reassigned', `${b.ref} was reassigned to another driver.`, 'trips');
    toDriver(s, driverId, 'REASSIGNMENT', 'New trip assigned', `${b.ref} has been added to your trips.`, `trip-${bookingId}`);
    toCustomer(s, b.customerId, 'REASSIGNMENT', 'Driver changed', `${b.ref}: your driver is now ${driver.name}.`, `booking-${bookingId}`);
    toAdmins(s, 'REASSIGNMENT', 'Trip reassigned', `${b.ref} is now with ${driver.name}.`, `assignment-${bookingId}`);
  }],

  advanceTrip: [['DRIVER'], (s, { bookingId, milestone }, actor) => {
    const { b, a, trip, driver } = driverTrip(s, actor, bookingId);
    const next = MILESTONES[trip.milestones.length];
    need(!milestone || milestone === next, 'Milestones must be recorded in order.');
    if (next === 'COMPLETED') need(trip.proof, 'Upload proof of service before completing the trip.');
    trip.milestones.push({ code: next, at: s.now });
    b.status = next === 'COMPLETED' ? 'COMPLETED' : 'IN_PROGRESS';
    if (next === 'COMPLETED') Object.assign(a, { status: 'COMPLETED', endedAt: s.now });
    const label = MILESTONE_LABELS[next];
    log(b, s, `Driver milestone: ${label}.`);
    toAdmins(s, 'TRIP', `Trip update: ${label}`, `${b.ref}: ${driver.name} updated the trip.`, `trip-${bookingId}`);
    toCustomer(s, b.customerId, 'TRIP', `Trip update: ${label}`, b.ref, `booking-${bookingId}`);
  }],
  uploadProof: [['DRIVER'], (s, { bookingId, fileName }, actor) => {
    const { trip } = driverTrip(s, actor, bookingId);
    need(trip.milestones.length === MILESTONES.indexOf('COMPLETED'), 'Proof can be uploaded after Arrived at Destination and before Completed.');
    need(text(fileName), 'Select one image.');
    trip.proof = { fileName, at: s.now };
  }],

  saveQuotation: [ADMIN, (s, d) => {
    const existing = d.id ? find(s.quotations, d.id, 'Quotation') : null;
    if (existing) need(existing.status === 'DRAFT', 'Only Draft quotations can be edited.');
    const b = find(s.bookings, existing?.bookingId || d.bookingId, 'Booking');
    need(b.status === 'PENDING', 'Quotations can only be prepared for Pending bookings.');
    if (!existing) need(!R.openQuote(s, b.id), 'This booking already has an open quotation.');
    check({ ...((!d.validUntil || R.dayStart(d.validUntil) < R.dayStart(s.now)) && { validUntil: 'Select today or a later date.' }), ...(!text(d.terms) && { terms: 'Enter the terms and conditions.' }) });
    // The amount is always the persisted booking estimate. No surcharges.
    const lines = [{ label: `Base fare (${b.distanceKm.toFixed(2)} km × RM ${b.rate.toFixed(2)})`, amount: b.estimatedFare }];
    const rec = { lines, total: b.estimatedFare, validUntil: R.dayStart(d.validUntil) + 24 * 60 * MIN - MIN, terms: text(d.terms) };
    if (existing) return Object.assign(existing, rec);
    const q = { id: nextId(s, 'q'), no: number(s, 'quotation', 'QT'), bookingId: b.id, status: 'DRAFT', createdAt: s.now, ...rec };
    s.quotations.push(q);
    return q;
  }],
  issueQuotation: [ADMIN, (s, { id }) => {
    const q = find(s.quotations, id, 'Quotation'), b = R.byId(s.bookings, q.bookingId);
    need(q.status === 'DRAFT', 'Only a Draft quotation can be issued.');
    need(b.status === 'PENDING', 'The booking is no longer Pending.');
    need(q.total === b.estimatedFare, 'The quotation no longer matches the booking estimate.');
    need(q.validUntil >= s.now, 'The validity date has passed.');
    Object.assign(q, { status: 'ISSUED', issuedAt: s.now, snapshot: { customer: structuredClone(R.byId(s.customers, b.customerId)), booking: structuredClone(b) } });
    log(b, s, `Quotation ${q.no} issued.`);
    toCustomer(s, b.customerId, 'QUOTATION', 'Quotation issued', `${q.no} for ${b.ref}.`, `quotation-${id}`);
  }],
  respondQuotation: [['CUSTOMER'], (s, { id, approve, reason }, actor) => {
    const q = find(s.quotations, id, 'Quotation'), b = ownBooking(s, actor, q.bookingId);
    need(R.quoteState(s, q) === 'ISSUED' && b.status === 'PENDING', 'Only an Issued, unexpired quotation on a Pending booking can be answered.');
    Object.assign(q, { status: approve ? 'APPROVED' : 'REJECTED', respondedAt: s.now, reason: text(reason) });
    log(b, s, `Quotation ${q.no} ${approve ? 'approved' : 'rejected'} by Customer.`);
    toAdmins(s, 'QUOTATION', `Quotation ${approve ? 'approved' : 'rejected'}`, `${q.no} for ${b.ref}.`, `quotation-${id}`);
  }],
  /** Records an external PO received from a Corporate Customer. */
  recordPO: [ADMIN, (s, d) => {
    const b = find(s.bookings, d.bookingId, 'Booking'), c = R.byId(s.customers, b.customerId);
    need(c.type === 'CORPORATE', 'Purchase Orders apply only to Corporate Customers.');
    need(!['CANCELLED', 'REJECTED'].includes(b.status), 'This booking is closed.');
    need(!R.poFor(s, b.id), 'This booking already has a Purchase Order.');
    const amount = R.round2(Number(d.amount)), errors = {};
    if (!text(d.reference)) errors.reference = 'Enter the PO reference number.';
    if (!d.date) errors.date = 'Select the PO date.';
    if (!(amount > 0)) errors.amount = 'Enter the PO amount.';
    if (!text(d.fileName)) errors.fileName = 'Attach the PO received from the Customer.';
    check(errors);
    const po = { id: nextId(s, 'po'), reference: text(d.reference), customerId: c.id, bookingId: b.id, quotationId: R.approvedQuote(s, b.id)?.id || null, date: d.date, amount, fileName: d.fileName, remarks: text(d.remarks), recordedAt: s.now };
    s.purchaseOrders.push(po);
    log(b, s, `Purchase Order ${po.reference} recorded.`);
    return po;
  }],
  confirmCharges: [ADMIN, (s, d) => {
    const b = find(s.bookings, d.bookingId, 'Booking'), trip = R.tripFor(s, b.id);
    need(b.status === 'COMPLETED', 'Final charges can be confirmed only after the trip is Completed.');
    need(!s.invoices.some((i) => i.bookingId === b.id), 'An invoice already exists for this booking.');
    const c = { toll: Number(d.toll || 0), parking: Number(d.parking || 0), additionalServiceMinutes: Number(d.additionalServiceMinutes || 0) };
    const errors = {};
    for (const k of ['toll', 'parking']) if (!(c[k] >= 0)) errors[k] = 'Enter 0 or more.';
    if (!Number.isInteger(c.additionalServiceMinutes) || c.additionalServiceMinutes < 0) errors.additionalServiceMinutes = 'Enter whole minutes, 0 or more.';
    check(errors);
    trip.charges = { ...c, confirmedAt: s.now };
    log(b, s, 'Final charges confirmed.');
  }],
  generateInvoice: [ADMIN, (s, { bookingId }) => {
    const b = find(s.bookings, bookingId, 'Booking'), trip = R.tripFor(s, bookingId);
    need(b.status === 'COMPLETED', 'The trip must be Completed.');
    need(trip.charges, 'Confirm the final charges first.');
    need(!s.invoices.some((i) => i.bookingId === bookingId), 'An invoice already exists for this booking.');
    const lines = R.invoiceLines(b, trip.charges), a = R.latestAssignment(s, bookingId);
    const inv = { id: nextId(s, 'inv'), no: number(s, 'invoice', 'INV'), bookingId, issuedAt: s.now, lines, total: R.total(lines),
      snapshot: { company: COMPANY, customer: structuredClone(R.byId(s.customers, b.customerId)), booking: structuredClone(b), driver: R.byId(s.drivers, a.driverId).name, plate: R.byId(s.vehicles, a.vehicleId).plate, completedAt: trip.milestones.at(-1).at } };
    s.invoices.push(inv);
    log(b, s, `Invoice ${inv.no} generated.`);
    toCustomer(s, b.customerId, 'INVOICE', 'Invoice issued', `${inv.no} for ${b.ref}.`, `invoice-${inv.id}`);
    toAdmins(s, 'INVOICE', 'Invoice generated', `${inv.no} for ${b.ref}.`, `invoice-${inv.id}`);
    return inv;
  }],
  /** One full-payment receipt per invoice, after the Admin confirms payment received outside the system. */
  generateReceipt: [ADMIN, (s, { invoiceId, paymentConfirmed }, actor) => {
    const inv = find(s.invoices, invoiceId, 'Invoice');
    need(!R.receiptFor(s, invoiceId), 'This invoice already has a receipt.');
    check(paymentConfirmed === true ? {} : { paymentConfirmed: 'Confirm that full payment was received.' });
    const rc = { id: nextId(s, 'rc'), no: number(s, 'receipt', 'RC'), invoiceId, bookingId: inv.bookingId, amount: inv.total, issuedAt: s.now, issuedBy: actor.id };
    s.receipts.push(rc);
    const b = R.byId(s.bookings, inv.bookingId);
    log(b, s, `Receipt ${rc.no} issued.`);
    toCustomer(s, b.customerId, 'RECEIPT', 'Receipt issued', `${rc.no} for ${inv.no}.`, `receipt-${rc.id}`);
    toAdmins(s, 'RECEIPT', 'Receipt issued', `${rc.no} for ${inv.no}.`, `receipt-${rc.id}`);
    return rc;
  }],

  savePricing: [ADMIN, (s, d) => {
    const selected = s.pricing.categories.filter((c) => Object.hasOwn(d.rates || {}, c.id));
    need(selected.length, 'Select a vehicle category.');
    const errors = {};
    for (const c of selected) if (!/^\d{1,10}(\.\d{1,2})?$/.test(String(d.rates[c.id])) || +d.rates[c.id] < 0.01) errors[c.id] = 'Enter a valid rate of at least RM 0.01.';
    check(errors);
    for (const c of selected) c.rate = Number(d.rates[c.id]);
  }],
  markRead: [[...ADMIN, 'CUSTOMER', 'DRIVER'], (s, { id }, actor) => {
    const n = find(s.notifications, id, 'Notification');
    need(ADMIN.includes(actor.role) ? n.to.role === 'ADMIN' : n.to.role === actor.role && n.to.id === actor.id, 'This notification belongs to another user.');
    if (!n.readBy.includes(actor.id)) n.readBy.push(actor.id);
  }],
  markAllRead: [[...ADMIN, 'CUSTOMER', 'DRIVER'], (s, _, actor) => s.notifications.filter((n) => (ADMIN.includes(actor.role) ? n.to.role === 'ADMIN' : n.to.role === actor.role && n.to.id === actor.id) && !n.readBy.includes(actor.id)).forEach((n) => n.readBy.push(actor.id))],
};

/** Returns { ok, state, result } or { ok:false, state: unchanged, error, fields }. */
export function dispatch(state, name, payload = {}, actor = { role: 'GUEST' }) {
  const [roles, handler] = ACTIONS[name];
  try {
    need(roles.includes(actor.role), 'You are not authorized to perform this action.');
    if (ADMIN.includes(actor.role)) {
      const a = R.byId(state.admins, actor.id);
      need(a && a.active && a.role === actor.role, 'Your Admin access is not active.');
    }
    const draft = structuredClone(state);
    const result = handler(draft, payload, actor);
    return { ok: true, state: draft, result };
  } catch (e) {
    if (e.name !== 'RuleError') throw e;
    return { ok: false, state, error: e.message, fields: e.fields };
  }
}
