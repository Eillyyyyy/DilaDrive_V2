// Synthetic demonstration data. Booking history is produced by running the real actions in time order.
import { myt, MIN, HOUR, DAY } from '../../domain/constants.js';
import { dispatch } from './actions.js';

export const DEMO_NOW = myt(2026, 11, 30, 9, 0);

const ADM = { role: 'ADMIN', id: 'a2' };

export function seedState() {
  const cat = (id, name, maxPax, rate) => ({ id, name, maxPax, rate });
  const veh = (id, plate, brand, model, category, pax, luggage, tax, status = 'ACTIVE') => ({ id, plate, brand, model, category, pax, luggage, roadtaxFile: `roadtax-sample-${id}.jpg`, roadtaxExpiry: myt(...tax), status });
  const drv = (n, name, vehicleId, lic, active = true) => ({ id: `d${n}`, name, email: `driver${n}@example.com`, phone: `012-000 ${String(1100 + n)}`, ic: `000000-00-${String(n).padStart(4, '0')}`, licenceNumber: `DEMO-LIC-${String(n).padStart(4, '0')}`,
    icFile: `ic-sample-d${n}.jpg`, licenceFile: `licence-sample-d${n}.jpg`, licenceExpiry: myt(...lic), vehicleId, active, createdAt: myt(2026, 10, 1) });
  const person = (id, name, email, phone, verification = 'VERIFIED') => ({ id, type: 'INDIVIDUAL', name, email, phone, company: null, verification, rejectionReason: '', active: true, registeredAt: myt(2026, 11, 2, 10) });
  const corp = (id, contact, email, phone, company) => ({ ...person(id, contact, email, phone), type: 'CORPORATE', company });

  let s = {
    version: 4, now: DEMO_NOW, seq: 100, counters: { booking: 0, quotation: 0, invoice: 0, receipt: 0 },
    pricing: { categories: [cat('SEDAN', 'Sedan', 4, 1.9), cat('MPV', 'MPV', 5, 2.6), cat('VAN10', '10-Seater Van', 8, 3.5), cat('VAN14', '14-Seater Van', 11, 4.2), cat('VAN18', '18-Seater Van', 15, 5)] },
    admins: [
      { id: 'a1', name: 'Farah Idris', email: 'superadmin@example.com', role: 'SUPER_ADMIN', active: true },
      { id: 'a2', name: 'Hakim Yusof', email: 'admin@example.com', role: 'ADMIN', active: true },
      { id: 'a3', name: 'Mei Ling Chong', email: 'admin2@example.com', role: 'ADMIN', active: false },
    ],
    customers: [
      person('c1', 'Aisyah Rahman', 'aisyah@example.com', '013-000 2001'),
      person('c2', 'Daniel Lee', 'daniel@example.com', '016-000 2002'),
      person('c3', 'Jason Goh', 'jason@example.com', '017-000 2003'),
      corp('c4', 'Norazlina Ahmad', 'travel@nusantara.example.com', '019-000 2004', { name: 'Nusantara Contoh Logistics Sdn Bhd', regNo: 'DEMO-000004-A', address: 'Demo address, Seksyen 15, Shah Alam', contact: 'Norazlina Ahmad' }),
      corp('c5', 'Vikram Nair', 'admin@seritek.example.com', '011-0000 2005', { name: 'Seri Contoh Teknologi Sdn Bhd', regNo: 'DEMO-000005-B', address: 'Demo address, Cyberjaya', contact: 'Vikram Nair' }),
      { ...person('c6', 'Hafizah Karim', 'hafizah@example.com', '014-000 2006', 'REJECTED'), rejectionReason: 'The phone number could not be reached during verification.' },
    ],
    vehicles: [
      veh('v1', 'VKL 4821', 'Proton', 'Persona', 'SEDAN', 4, 7, [2027, 6, 30]), veh('v2', 'WXY 1934', 'Toyota', 'Vios', 'SEDAN', 4, 7, [2027, 3, 15]), veh('v3', 'BQR 7710', 'Honda', 'City', 'SEDAN', 4, 7, [2027, 8, 1]),
      veh('v4', 'VAB 2288', 'Toyota', 'Innova', 'MPV', 5, 12, [2027, 5, 20]), veh('v5', 'VDE 5521', 'Nissan', 'Serena', 'MPV', 5, 13, [2026, 12, 18]),
      veh('v6', 'WTR 8042', 'Hyundai', 'Starex', 'VAN10', 8, 18, [2027, 4, 9]), veh('v7', 'VJM 3310', 'Hyundai', 'Staria', 'VAN10', 8, 18, [2027, 9, 12]),
      veh('v8', 'VCF 9012', 'Toyota', 'Hiace', 'VAN14', 11, 24, [2027, 2, 28]), veh('v9', 'BNM 4456', 'Nissan', 'NV350', 'VAN14', 11, 24, [2027, 7, 7]),
      veh('v10', 'VGH 7788', 'Toyota', 'Hiace High Roof', 'VAN18', 15, 32, [2027, 1, 31]),
      veh('v11', 'VKK 6001', 'Toyota', 'Veloz', 'MPV', 5, 11, [2027, 5, 5], 'MAINTENANCE'), veh('v12', 'VPL 1022', 'Proton', 'Saga', 'SEDAN', 4, 6, [2026, 11, 20]),
      veh('v13', 'VQS 3098', 'Perodua', 'Bezza', 'SEDAN', 4, 6, [2027, 6, 6]),
    ],
    drivers: [
      drv(1, 'Ahmad Faizal bin Rosli', 'v1', [2028, 3, 1]), drv(2, 'Tan Wei Ming', 'v2', [2027, 11, 12]), drv(3, 'Nurul Aina binti Hassan', 'v3', [2026, 12, 15]),
      drv(4, 'Rajesh a/l Subramaniam', 'v4', [2028, 1, 20]), drv(5, 'Mohd Syafiq bin Ramli', 'v5', [2027, 8, 18]), drv(6, 'Lim Chee Keong', 'v6', [2029, 2, 2]),
      drv(7, 'Azman bin Daud', 'v7', [2027, 10, 30]), drv(8, 'Kumar a/l Maniam', 'v8', [2028, 6, 14]), drv(9, 'Hafiz bin Ismail', 'v9', [2027, 4, 25]),
      drv(10, 'Wong Kah Wai', 'v10', [2028, 9, 9]), drv(11, 'Siti Khadijah binti Omar', 'v11', [2027, 12, 1]), drv(12, 'Farid bin Jamal', null, [2027, 7, 15]),
      drv(13, 'Zulhilmi bin Aziz', 'v13', [2027, 3, 3], false),
    ],
    bookings: [], assignments: [], trips: [], quotations: [], purchaseOrders: [], invoices: [], receipts: [], notifications: [],
  };

  const events = [], ids = {};
  const at = (time, name, payload, actor = ADM) => events.push({ time, name, payload, actor });
  const nov = (d, h, m = 0) => myt(2026, 11, d, h, m);
  const dec = (d, h, m = 0) => myt(2026, 12, d, h, m);

  function booking(key, cid, from, to, pickupAt, category, pax, luggage, submitted, opts = {}) {
    const [large = 0, medium = 0, small = 0] = luggage;
    const quoted = ['wanted', 'draft', 'issued', 'approved', 'rejected', 'po'].includes(opts.quote);
    events.push({ time: submitted, name: 'submitBooking', key, actor: { role: 'CUSTOMER', id: cid },
      payload: { pickupId: from, dropoffId: to, pickupAt, category, pax, luggage: { large, medium, small }, special: opts.special || '', flight: opts.flight, quotationRequested: quoted, poRequested: opts.quote === 'po' || !!opts.po } });
    const flow = opts.flow; if (!flow) return;
    const t = submitted + 20 * MIN;
    if (quoted && opts.quote !== 'wanted') {
      at(t, 'saveQuotation', () => ({ bookingId: ids[key], validUntil: s.now + 14 * DAY, terms: 'Demonstration terms. Actual toll, parking and additional service minutes (RM1.00 per minute) are charged on the invoice.' }));
      if (opts.quote !== 'draft') at(t + 5 * MIN, 'issueQuotation', () => ({ id: s.quotations.find((q) => q.bookingId === ids[key]).id }));
      if (['approved', 'rejected', 'po'].includes(opts.quote)) at(t + 25 * MIN, 'respondQuotation', () => ({ id: s.quotations.find((q) => q.bookingId === ids[key]).id, approve: opts.quote !== 'rejected', reason: opts.quote === 'rejected' ? 'The amount is above our budget.' : '' }), { role: 'CUSTOMER', id: cid });
      if (opts.quote === 'po') at(t + 35 * MIN, 'recordPO', () => ({ bookingId: ids[key], reference: `PO-${cid.toUpperCase()}-${key.toUpperCase()}`, date: nov(1, 0), amount: s.quotations.find((q) => q.bookingId === ids[key]).total, fileName: `po-sample-${key}.pdf`, remarks: 'Received by email.' }));
    }
    if (flow.driver) at(t + 45 * MIN, 'confirmBooking', () => ({ bookingId: ids[key], driverId: flow.driver }));
    (flow.steps || []).forEach((time, i) => {
      const actor = { role: 'DRIVER', id: flow.driver };
      if (i === 4) at(time - 2 * MIN, 'uploadProof', () => ({ bookingId: ids[key], fileName: `proof-sample-${key}.jpg` }), actor);
      at(time, 'advanceTrip', () => ({ bookingId: ids[key] }), actor);
    });
    if (flow.charges) at(flow.charges[0], 'confirmCharges', () => ({ bookingId: ids[key], ...flow.charges[1] }));
    if (flow.invoice) at(flow.invoice, 'generateInvoice', () => ({ bookingId: ids[key] }));
    if (flow.receipt) at(flow.receipt, 'generateReceipt', () => ({ invoiceId: s.invoices.find((i) => i.bookingId === ids[key]).id, paymentConfirmed: true }));
  }
  const run = (start, mins) => mins.map((m) => start + m * MIN);

  at(nov(15, 9), 'savePricing', { rates: { SEDAN: 2, MPV: 2.6, VAN10: 3.5, VAN14: 4.2, VAN18: 5 }, }, { role: 'SUPER_ADMIN', id: 'a1' });
  booking('k01', 'c1', 'klsentral', 'klia1', nov(10, 9), 'SEDAN', 2, [1, 1], nov(8, 11), { flight: { number: 'MH 000', time: '12:40' }, flow: { driver: 'd1', steps: run(nov(10, 8, 30), [0, 25, 32, 118, 125]), charges: [nov(10, 15), { toll: 18.6, parking: 8 }], invoice: nov(10, 15, 5), receipt: nov(13, 11) } });
  booking('k02', 'c4', 'shahalam', 'klia1', nov(12, 14), 'VAN14', 10, [4, 4], nov(10, 9), { quote: 'po', flow: { driver: 'd8', steps: run(nov(12, 13, 15), [0, 40, 50, 120, 128]), charges: [nov(12, 18), { toll: 22.4, parking: 15 }], invoice: nov(12, 18, 10), receipt: nov(20, 15) } });
  booking('k03', 'c2', 'ss2', 'putrajaya', nov(18, 8), 'MPV', 4, [0, 3], nov(16, 10), { flow: { driver: 'd4', steps: run(nov(18, 7, 30), [0, 25, 33, 82, 88]), charges: [nov(18, 12), { toll: 9.8, additionalServiceMinutes: 45 }], invoice: nov(18, 12, 5) } });
  booking('k04', 'c5', 'cyberjaya', 'klcc', nov(24, 10), 'VAN10', 7, [0, 5], nov(22, 9), { quote: 'approved', flow: { driver: 'd6', steps: run(nov(24, 9, 20), [0, 32, 41, 98, 104]) } });
  booking('k05', 'c3', 'klia2', 'bangsar', nov(27, 16, 30), 'SEDAN', 1, [1], nov(25, 14), { flight: { number: 'AK 000', time: '15:45' }, flow: { driver: 'd2', steps: run(nov(27, 15, 45), [0, 40, 52, 145, 150]) } });
  booking('k06', 'c1', 'klcc', 'klia1', nov(30, 6), 'SEDAN', 2, [2], nov(28, 8), { flight: { number: 'MH 001', time: '09:55' }, flow: { driver: 'd1', steps: run(nov(30, 5, 20), [0, 32, 41, 115, 120]) } });
  booking('k07', 'c2', 'sunway', 'klia2', nov(30, 8, 30), 'MPV', 4, [2, 2], nov(28, 12), { flow: { driver: 'd4', steps: run(nov(30, 7, 55), [0, 28, 38, 62]) } });
  booking('k08', 'c5', 'klsentral', 'genting', nov(30, 9, 30), 'VAN10', 6, [0, 4, 2], nov(28, 15), { quote: 'approved', flow: { driver: 'd7', steps: [nov(30, 8, 45)] } });
  booking('k10', 'c1', 'bangsar', 'szb', nov(30, 10, 30), 'SEDAN', 1, [0, 1], nov(29, 9), { flow: { driver: 'd3' } });
  booking('k09', 'c3', 'klia1', 'midvalley', nov(30, 14), 'SEDAN', 2, [1, 1], nov(29, 10), { flight: { number: 'SQ 000', time: '13:05' }, flow: { driver: 'd2' } });
  booking('k11', 'c4', 'shahalam', 'melaka', dec(1, 7), 'VAN14', 11, [2, 8], nov(27, 9), { quote: 'po', special: 'Please arrive 15 minutes early at the main lobby.', flow: { driver: 'd9' } });
  booking('k12', 'c2', 'ampang', 'seremban', dec(3, 11), 'MPV', 3, [0, 2], nov(29, 11), { flow: { driver: 'd5' } });
  booking('k13', 'c5', 'klia1', 'cyberjaya', dec(8, 15), 'VAN10', 8, [4, 2], nov(26, 16), { quote: 'approved', flow: { driver: 'd6' } });
  booking('k20', 'c1', 'midvalley', 'genting', dec(4, 9), 'SEDAN', 2, [0, 1], nov(28, 17));
  at(nov(29, 8), 'cancelBooking', () => ({ id: ids.k20 }), { role: 'CUSTOMER', id: 'c1' });
  booking('k21', 'c2', 'klcc', 'ampang', nov(30, 20), 'SEDAN', 1, [], nov(28, 19));
  at(nov(28, 20), 'rejectBooking', () => ({ id: ids.k21, reason: 'Duplicate request confirmed with the customer by phone.' }));
  booking('k19', 'c2', 'midvalley', 'portklang', dec(2, 18), 'SEDAN', 2, [1, 1], nov(28, 21));
  booking('k16', 'c5', 'shahalam', 'melaka', dec(6, 9), 'VAN18', 14, [0, 10, 4], nov(29, 12), { quote: 'issued', flow: {} });
  booking('k17', 'c4', 'klia1', 'genting', dec(7, 10), 'VAN14', 9, [3, 6], nov(29, 14), { quote: 'approved', po: true, flow: {} });
  booking('k18', 'c3', 'szb', 'ipoh', dec(10, 13), 'MPV', 4, [1, 3], nov(29, 16), { quote: 'rejected', flow: {} });
  booking('k22', 'c5', 'putrajaya', 'melaka', dec(12, 8), 'VAN14', 10, [0, 6], nov(29, 17), { quote: 'draft', flow: {} });
  booking('k15', 'c4', 'klsentral', 'ipoh', dec(5, 8), 'VAN10', 7, [2, 5], nov(29, 18), { quote: 'wanted' });
  at(nov(29, 21), 'registerCustomer', { type: 'INDIVIDUAL', name: 'Priya Devi', email: 'priya@example.com', phone: '018-000 2007' }, { role: 'GUEST' });
  at(nov(30, 8, 10), 'registerCustomer', { type: 'CORPORATE', name: 'Amirul Hadi', email: 'ops@bayuevents.example.com', phone: '012-000 2008', company: { name: 'Bayu Contoh Events Sdn Bhd', regNo: 'DEMO-000008-C', address: 'Demo address, Petaling Jaya', contact: 'Amirul Hadi' } }, { role: 'GUEST' });
  booking('k14', 'c1', 'klsentral', 'klia1', dec(1, 9), 'MPV', 2, [4], nov(30, 8, 40), { flight: { number: 'MH 002', time: '12:15' }, special: 'Four large suitcases.' });

  events.sort((a, b) => a.time - b.time);
  for (const e of events) {
    s.now = e.time;
    const payload = typeof e.payload === 'function' ? e.payload() : e.payload;
    const r = dispatch(s, e.name, payload, e.actor);
    if (!r.ok) throw new Error(`Seed ${e.name} ${e.key || payload.bookingId || ''}: ${r.error} ${JSON.stringify(r.fields || '')}`);
    s = r.state;
    if (e.key) ids[e.key] = r.result.id;
  }
  s.now = DEMO_NOW;
  s.notifications.forEach((n) => { if (n.to.role === 'ADMIN' && n.at < DEMO_NOW - 16 * HOUR) n.readBy.push('a1', 'a2'); });
  s.pricing.categories.find((c) => c.id === 'VAN18').rate = null;
  return s;
}
