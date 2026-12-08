import test from 'node:test';
import assert from 'node:assert/strict';
import { canCreateQuote } from '../src/approved/services/queries.js';
import { execute } from '../src/approved/services/api/write.js';
import { loadSnapshot, targetRoute } from '../src/approved/services/api/read.js';

const emptyPage = { items: [], total: 0 };
const admin = { id: 'admin', role: 'ADMIN', fullName: 'Fixture Admin', status: 'ACTIVE' };

test('the approved snapshot uses the document catalogue and excludes the privileged account listing for Admin', async () => {
  const requests = [];
  const mock = async (path, options) => {
    requests.push([path, options?.query]);
    if (path === '/vehicle-categories') return [{ id: 'sedan-id', name: 'Sedan', maxPassengers: 4, ratePerKm: '2.25' }];
    if (path === '/business-documents') return { items: [{ id: 'quote-1', type: 'QUOTATION' }], total: 1 };
    if (path === '/business-documents/QUOTATION/quote-1') return { document: { id: 'quote-1', amount: 54, status: 'DRAFT' } };
    return emptyPage;
  };
  const data = await loadSnapshot(mock, admin);
  assert.equal(data.quotations[0].total, 54);
  assert.deepEqual(data.pricing.categories[0], { id:'SEDAN', apiId:'sedan-id', name:'Sedan', maxPax:4, rate:2.25 });
  assert.equal(requests.some(([path, query]) => path === '/accounts' && query.role === 'ADMIN'), false);
  assert.equal(requests.some(([path]) => path === '/quotations'), false);
});

test('approval reuses the hold and replacement assignment uses the server pair and expected assignment', async () => {
  const s = {
    assignments: [{ bookingId:'b', driverId:'old-driver', status:'HELD' }],
    bookings: [{ id:'b', pickupAt:Date.now() + 1800000 }],
    replacements: { bookingId:'b', currentAssignmentId:'held-id', resources:[{driverId:'new-driver', vehicleId:'new-vehicle'}] },
  };
  const calls = [];
  const api = async (path, options) => calls.push([path,options.method,options.body]);
  await execute(api,s,'confirmBooking',{bookingId:'b',driverId:'old-driver'});
  await execute(api,s,'confirmBooking',{bookingId:'b',driverId:'new-driver'});
  await execute(api,s,'reassignTrip',{bookingId:'b',driverId:'new-driver',reason:'Emergency fixture'});
  assert.deepEqual(calls,[
    ['/bookings/b/decision','POST',{decision:'APPROVE'}],
    ['/bookings/b/decision','POST',{decision:'APPROVE',replacementVehicleId:'new-vehicle'}],
    ['/bookings/b/reassign','POST',{expectedAssignmentId:'held-id',replacementVehicleId:'new-vehicle',emergency:true,reason:'Emergency fixture'}],
  ]);
});

test('the approved data adapter keeps references separate from UUIDs and historical snapshots', async () => {
  const bookingId = '28d028da-6931-40d4-8d08-e51632301588';
  const old = 'BK-09f89be7-a791-45a0-9cce-532293814e28';
  const reference = 'BK-26-10000';
  const docs = {
    QUOTATION: { id: 'quote-uuid', bookingId, number: 'QT-26-0001-R02', snapshot: { bookingReference: old } },
    PURCHASE_ORDER: { id: 'po-uuid', bookingId, reference: 'CORP/26/01' },
    INVOICE: { id: 'invoice-uuid', bookingId, number: 'INV-26-0001', snapshot: { bookingReference: old } },
    RECEIPT: { id: 'receipt-uuid', bookingId, number: 'RCT-26-0001' },
  };
  const api = async (path) => {
    if (path === '/vehicle-categories') return [];
    if (path === '/bookings') return { items: [{ id: bookingId, reference, legacyReference: old }], total: 1 };
    if (path === '/business-documents') {
      return { items: Object.entries(docs).map(([type, d]) => ({type, id: d.id, bookingReference: reference})), total: 4 };
    }
    if (path.startsWith('/business-documents/')) return { document: docs[path.split('/')[2]] };
    return emptyPage;
  };
  const data = await loadSnapshot(api, admin);
  assert.equal(data.bookings[0].id, bookingId);
  assert.equal(data.bookings[0].ref, reference);
  assert.equal(data.bookings[0].legacyReference, old);
  assert.equal(data.quotations[0].no, docs.QUOTATION.number);
  assert.equal(data.quotations[0].snapshot.booking.ref, old);
  assert.equal(data.purchaseOrders[0].reference, docs.PURCHASE_ORDER.reference);
  assert.equal(data.invoices[0].no, docs.INVOICE.number);
  assert.equal(data.invoices[0].bookingReference, reference);
  assert.equal(data.invoices[0].snapshot.booking.ref, old);
  assert.equal(data.receipts[0].no, docs.RECEIPT.number);
});

test('receipt requires the payment confirmation and sends the API payment metadata', async () => {
  const calls = [];
  const api = async (...args) => calls.push(args);
  const input = {invoiceId:'invoice', amountReceived:'100.60', paymentMethod:'ONLINE', paymentDate:'2026-12-08T10:45', paymentReference:'REF'};
  await assert.rejects(execute(api, {}, 'generateReceipt', input), /Confirm full external/);
  assert.equal(calls.length,0);
  await execute(api, {}, 'generateReceipt', { ...input, paymentConfirmed:true });
  assert.deepEqual(calls[0][1].query,{invoiceId:'invoice'});
  assert.deepEqual(calls[0][1].body,{amountReceived:100.6,paymentMethod:'ONLINE',paymentDate:'2026-12-08T02:45:00.000Z',paymentReference:'REF',remarks:undefined});
});

test('notification trip UUID maps to the approved booking-based trip link', () => {
  const data = { trips:[{id:'trip-1', bookingId:'booking-1'}] };
  assert.equal(targetRoute('/trips/trip-1',data), 'trip-booking-1');
  assert.equal(targetRoute('/business-documents/RECEIPT/r',data), 'receipt-r');
  assert.equal(targetRoute('https://invalid.example',data), 'notifications');
});


test('revision eligibility follows the latest version and pending booking state', () => {
  const b = {id:'b',status:'PENDING'};
  const q = (revision,status) => ({bookingId:'b',revision,status});
  assert.equal(canCreateQuote({quotations:[q(2,'ISSUED'),q(1,'SUPERSEDED')]},b),true);
  assert.equal(canCreateQuote({quotations:[q(1,'ISSUED'),q(2,'DRAFT')]},b),false);
  assert.equal(canCreateQuote({quotations:[q(1,'ISSUED'),q(2,'APPROVED')]},b),false);
  assert.equal(canCreateQuote({quotations:[]},{...b,status:'ASSIGNED'}),false);
});

test('account notifications target the authorized account section', () => {
  const data = {customers:[{id:'c'}],drivers:[{id:'d'}],admins:[{id:'a'}]};
  assert.equal(targetRoute('/accounts/c',data),'customer-c');
  assert.equal(targetRoute('/accounts/d',data),'driver-d');
  assert.equal(targetRoute('/accounts/a',data),'admins');
  assert.equal(targetRoute('/accounts/unknown',data),'notifications');
});
