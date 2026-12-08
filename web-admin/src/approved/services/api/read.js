const time = (value) => value ? Date.parse(value) : null;
const date = (value) => value ? time(value + 'T00:00:00+08:00') : null;
const number = (value) => value == null ? null : Number(value);
const categoryKey = (category) => ({4:'SEDAN',5:'MPV',8:'VAN10',11:'VAN14',15:'VAN18'})[category?.maxPassengers] ?? category?.id;
const account = (a) => ({ ...a, name: a.fullName, active: a.status === 'ACTIVE', registeredAt: time(a.createdAt) });
const customer = ({ account: a, customer: c }) => ({
  ...account(a), type: c.type, verification: c.verificationStatus, rejectionReason: c.rejectionReason,
  company: c.type === 'CORPORATE' ? { name: c.companyName, regNo: c.companyRegNo, address: c.companyAddress, contact: c.contactPerson } : null,
});
const driver = ({ account: a, driver: d }, vehicles) => ({
  ...account(a), licenceNumber: d.licenceNumber, licenceExpiry: date(d.licenceExpiryDate),
  vehicleId: (vehicles.find(v => v.driverId === a.id && v.status === 'ACTIVE') || vehicles.find(v => v.driverId === a.id))?.id,
  icFile: { path: '/accounts/' + a.id + '/documents/IC', name: 'Identity document' },
  licenceFile: { path: '/accounts/' + a.id + '/documents/LICENCE', name: 'Driving licence' },
});
const vehicle = (v) => ({
  ...v, plate: v.registrationNumber, category: categoryKey(v.category), driverId: v.driver?.id,
  pax: v.passengerCapacity, luggage: v.luggageCapacity, roadtaxExpiry: date(v.roadtaxExpiryDate),
  roadtaxFile: { path: '/vehicles/' + v.id + '/documents/roadtax', name: 'Roadtax document' },
});
const charges = (c) => c && ({
  toll: Number(c.tollFee), parking: Number(c.parkingFee), additionalServiceMinutes: c.extraMinutes,
  base: Number(c.baseFare), extraCharge: Number(c.extraCharge), total: Number(c.finalFare),
  confirmedAt: time(c.confirmedAt), confirmedBy: c.confirmedBy,
});
const booking = (b) => ({
  ...b, ref: b.reference, customerId: b.customer?.id, category: categoryKey(b.category),
  pickupId: b.pickup, dropoffId: b.dropoff, pickupAt: time(b.pickupAt), estimatedEnd: time(b.estimatedEndAt),
  durationMinutes: Math.round((time(b.estimatedEndAt) - time(b.pickupAt)) / 60000),
  createdAt: time(b.createdAt), pax: b.passengers, special: b.specialRequest,
  quotationRequested: b.quotationRequired, poRequested: b.purchaseOrderRequired, reason: b.rejectionReason,
  flight: b.flight && { ...b.flight, time: b.flight.at ? new Intl.DateTimeFormat('en-MY', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(b.flight.at)) : '' },
  distanceKm: Number(b.distanceKm), rate: Number(b.rateSnapshot), estimatedFare: Number(b.estimatedFare),
  extraHourRate: number(b.extraHourRateSnapshot),
  history: [{ status: 'PENDING', at: time(b.createdAt) }, ...(b.verifiedAt ? [{ status: b.status === 'REJECTED' ? 'REJECTED' : 'ASSIGNED', at: time(b.verifiedAt), note: b.rejectionReason }] : [])],
});
const trip = (t) => ({
  ...t, charges: charges(t.charges), proof: t.proofAvailable && { fileName: { path: '/trips/' + t.id + '/proof', name: 'Proof of service' }, at: time(t.proofUploadedAt) },
  milestones: [t.assignmentConfirmedAt, t.milestones?.onTheWayAt, t.milestones?.arrivedPickupAt, t.milestones?.pickedUpAt,
    t.milestones?.arrivedDestinationAt, t.milestones?.completedAt].map(at => at ? { at: time(at) } : null).filter(Boolean),
});
const quote = (q) => ({ ...q, no: q.number, createdAt: time(q.createdAt || q.issuedAt), issuedAt: time(q.issuedAt), validUntil: time(q.validUntil),
  respondedAt: time(q.respondedAt), reason: q.rejectionReason, total: Number(q.amount),
  lines: [{ label: 'Transport fare', amount: Number(q.amount) }] });
const documentPath = (type, id) => '/business-documents/' + type + '/' + id;
const kinds = { bookings: 'booking', assignments: 'assignment', trips: 'trip', customers: 'customer', accounts: 'customer',
  drivers: 'driver', vehicles: 'vehicle', quotations: 'quotation', 'purchase-orders': 'po', invoices: 'invoice', receipts: 'receipt' };
const docKinds = { QUOTATION: 'quotation', PURCHASE_ORDER: 'po', INVOICE: 'invoice', RECEIPT: 'receipt' };
export function targetRoute(path, data) {
  const [kind, first, second] = (path || '').replace(/^\//, '').split('/');
  if (kind === 'business-documents') return docKinds[first] && second ? docKinds[first] + '-' + second : 'notifications';
  if (!kinds[kind] || !first) return 'notifications';
  if (kind === 'accounts') {
    if (data.customers?.some(a => a.id === first)) return 'customer-' + first;
    if (data.drivers?.some(a => a.id === first)) return 'driver-' + first;
    if (data.admins?.some(a => a.id === first)) return 'admins';
    return 'notifications';
  }
  const id = kind === 'trips' ? data.trips.find(t => t.id === first)?.bookingId : first;
  return id ? kinds[kind] + '-' + id : 'notifications';
}
async function pages(api, path, query, signal) {
  const rows = [];
  for (let page = 0; ; page++) {
    const result = await api(path, { query: { ...query, size: 100, page }, signal });
    rows.push(...result.items);
    if (rows.length >= result.total || !result.items.length) return rows;
  }
}
async function hydrate(rows, load) {
  const found = [];
  for (let i = 0; i < rows.length; i += 8) {
    found.push(...await Promise.all(rows.slice(i, i + 8).map(load)));
  }
  return found;
}
export async function loadSnapshot(api, profile, signal) {
  const list = (path, query) => pages(api, path, query, signal);
  const details = (rows) => hydrate(rows, row => api('/accounts/' + row.id, { signal }));
  const [customerRows, driverRows, adminRows, vehicleRows, bookingRows, tripRows, docs, notes, categories] = await Promise.all([
    list('/accounts', { role: 'CUSTOMER' }), list('/accounts', { role: 'DRIVER' }),
    profile.role === 'SUPER_ADMIN' ? list('/accounts', { role: 'ADMIN' }) : [],
    list('/vehicles'), list('/bookings'), list('/trips'), list('/business-documents'), list('/notifications'),
    api('/vehicle-categories', { signal }),
  ]);
  const [customerDetails, driverDetails, documentDetails, tripDetails] = await Promise.all([
    details(customerRows), details(driverRows),
    hydrate(docs, async d => ({ summary: d, ...(await api(documentPath(d.type, d.id), { signal })) })),
    hydrate(tripRows, t => api('/trips/' + t.id, { signal })),
  ]);
  const vehicles = vehicleRows.map(vehicle), bookings = bookingRows.map(booking), trips = tripDetails.map(trip);
  const customers = customerDetails.map(customer), drivers = driverDetails.map(d => driver(d, vehicles));
  const quotations = [], purchaseOrders = [], invoices = [], receipts = [];
  for (const { summary, document: d } of documentDetails) {
    const b = bookings.find(item => item.id === d.bookingId);
    const t = trips.find(item => item.bookingId === d.bookingId);
    if (summary.type === 'QUOTATION') {
      const q = quote(d), snap = d.snapshot;
      if (snap && b) q.snapshot = {
        booking: { ...b, ref: snap.bookingReference ?? b.ref, pickupId: { address: snap.pickup || b.pickup?.address },
          dropoffId: { address: snap.dropoff || b.dropoff?.address }, pickupAt: time(snap.serviceTime) || b.pickupAt },
        customer: { name: snap.customer, email: snap.customerEmail, company: snap.companyName ?
          { name: snap.companyName, address: snap.companyAddress, regNo: snap.companyRegistration, contact: snap.customer } : null },
      };
      quotations.push(q);
    }
    if (summary.type === 'PURCHASE_ORDER') {
      purchaseOrders.push({ ...d, date: date(d.date), recordedAt: time(d.recordedAt), customerId: b?.customerId,
        fileName: { path: documentPath(summary.type, d.id) + '/pdf', name: d.reference + '.pdf' } });
    }
    if (summary.type === 'INVOICE') {
      const snap = d.snapshot || {};
      const savedBooking = b && { ...b, ref: snap.bookingReference ?? b.ref, pickupId: { address: snap.pickup || b.pickup?.address },
        dropoffId: { address: snap.dropoff || b.dropoff?.address }, pickupAt: time(snap.serviceTime) || b.pickupAt };
      invoices.push({ ...d, no: d.number, bookingReference: summary.bookingReference ?? b?.ref,
        total: Number(d.amount), issuedAt: time(d.issuedAt),
        lines: [{ label: 'Base fare', amount: Number(snap.baseFare ?? t?.charges?.base ?? d.amount) },
          { label: 'Toll', amount: Number(snap.tollFee ?? 0) }, { label: 'Parking', amount: Number(snap.parkingFee ?? 0) },
          { label: 'Additional service time', amount: Number(snap.extraCharge ?? 0) }],
        snapshot: { ...snap, booking: savedBooking, customer: { name: snap.customer, email: snap.customerEmail, company: snap.companyName ? { name: snap.companyName, regNo: snap.companyRegistration, address: snap.companyAddress, contact: snap.customer } : null },
          driver: snap.driverName || t?.driverName, plate: snap.registrationNumber || t?.vehicle?.registrationNumber,
          completedAt: time(snap.completedAt) || t?.milestones?.at(-1)?.at, company: {} } });
    }
    if (summary.type === 'RECEIPT') receipts.push({ ...d, no: d.number, amount: Number(d.amountReceived), issuedAt: time(d.issuedAt) });
  }
  const assignments = [];
  for (const b of bookings) {
    const t = trips.find(item => item.bookingId === b.id);
    const history = t?.assignmentHistory || [];
    const current = b.assignment;
    for (const h of [...history].reverse()) {
      const v = vehicles.find(item => item.plate === h.registrationNumber);
      const matchesCurrent = h.status === current?.status && h.registrationNumber === current?.resource?.registrationNumber;
      assignments.push({ id: h.id, bookingId: b.id, driverId: matchesCurrent ? current.resource.driverId : drivers.find(d => d.name === h.driverName)?.id,
        vehicleId: matchesCurrent ? current.resource.vehicleId : v?.id, driverName: h.driverName, plate: h.registrationNumber,
        pickupAt: time(h.reservedFrom), endedAt: time(h.reservedUntil), confirmedAt: time(h.confirmedAt), status: h.status });
    }
    if (current && current.resource && !history.some(h => h.status === current.status && h.registrationNumber === current.resource.registrationNumber)) {
      assignments.push({ id: b.id, bookingId: b.id, driverId: current.resource.driverId, vehicleId: current.resource.vehicleId,
        pickupAt: time(current.reservedFrom), endedAt: time(current.reservedUntil), confirmedAt: time(current.confirmedAt), status: current.status });
    }
  }
  const data = { now: Date.now(), admins: [account(profile), ...adminRows.filter(a => a.id !== profile.id).map(account)],
    customers, drivers, vehicles, bookings, assignments, trips, quotations, purchaseOrders, invoices, receipts,
    pricing: { categories: categories.map(c => ({ id: categoryKey(c), apiId: c.id, name: c.name, maxPax: c.maxPassengers, rate: number(c.ratePerKm) })), history: [] },
  };
  return { ...data, notifications: notes.map(n => ({
    ...n, type: n.type.split('_')[0], desc: n.message, at: time(n.createdAt),
    readBy: n.read ? [profile.id] : [], to: { role: 'ADMIN' }, target: targetRoute(n.targetRoute, data),
  })) };
}
