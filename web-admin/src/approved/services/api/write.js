import { categoryOf, heldAssignment, tripFor, approvedQuote } from '../queries.js';
const localDate = (value) => value ? new Date(Number(value) + 8 * 3600000).toISOString().slice(0,10) : null;
function instant(value) {
  const date = new Date(typeof value === 'number' ? value : value + '+08:00');
  if (!value || !Number.isFinite(date.getTime())) throw Error('Enter a valid date and time (MYT).');
  return date.toISOString();
}
function multipart(part, value, files) {
  const form = new FormData();
  form.append(part, new Blob([JSON.stringify(value)], {type:'application/json'}));
  for (const [key, file] of Object.entries(files)) if (file instanceof File) form.append(key, file);
  return form;
}
const contact = (p) => ({ fullName: p.name?.trim(), phone: p.phone?.trim() });
const identity = (p) => ({ ...contact(p), email: p.email?.trim(), password: p.password });
const licence = (p) => ({ licenceNumber: p.licenceNumber?.trim(), licenceExpiryDate: localDate(p.licenceExpiry) });
export async function execute(api, s, operation, p) {
  const request = (path, method, body, query) => api(path, { method, body, query });
  const account = (id, body) => request('/accounts/' + id, 'PATCH', body);
  const auth = (id, decision, reason) => request('/accounts/' + id + '/verification', 'POST', { decision, reason });
  const bookingPath = (id, action) => '/bookings/' + id + '/' + action;
  switch (operation) {
    case 'verifyCustomer': return auth(p.id, 'VERIFIED');
    case 'rejectCustomer': return auth(p.id, 'REJECTED', p.reason);
    case 'updateOwnAdminProfile': return account('me', { fullName: p.name.trim() });
    case 'updateCustomerByAdmin': return account(p.id, { ...contact(p), customer: p.company && {
      companyName: p.company.name, companyRegNo: p.company.regNo, companyAddress: p.company.address, contactPerson: p.company.contact,
    }});
    case 'saveAdmin':
      if (p.id && s.admins.find(a => a.id === p.id)?.active !== p.active) throw Error('Account access status is managed outside this portal.');
      return p.id ? account(p.id, contact(p)) :
      request('/accounts', 'POST', { identity: identity(p), role: 'ADMIN' });
    case 'saveDriver': {
      const driver = licence(p);
      if (!p.id && (!(p.icFile instanceof File) || !(p.licenceFile instanceof File))) throw Error('Choose both required identity images.');
      const response = p.id
        ? await account(p.id, p.licenceFile instanceof File ? multipart('account', { ...contact(p), driver }, { licenceImage: p.licenceFile }) : { ...contact(p), driver })
        : await request('/accounts', 'POST', multipart('account', { identity: identity(p), role: 'DRIVER', driver: { ...driver, icNumber: p.ic } }, { icImage: p.icFile, licenceImage: p.licenceFile }));
      return response.account ?? response;
    }
    case 'saveVehicle': {
      if (!p.id && !(p.roadtaxFile instanceof File)) throw Error('Choose a roadtax image.');
      const metadata = { driverId: p.driverId || null, categoryId: categoryOf(s,p.category)?.apiId,
        registrationNumber: p.plate, brand: p.brand, model: p.model, passengerCapacity: Number(p.pax),
        luggageCapacity: Number(p.luggage), roadtaxExpiryDate: localDate(p.roadtaxExpiry), status: p.status };
      return request('/vehicles' + (p.id ? '/' + p.id : ''), p.id ? 'PATCH' : 'POST',
        !p.id || p.roadtaxFile instanceof File ? multipart('vehicle', metadata, { roadtaxImage: p.roadtaxFile }) : metadata);
    }
    case 'confirmBooking': {
      const held = heldAssignment(s, p.bookingId);
      const replacement = s.replacements?.resources.find(r => r.driverId === p.driverId);
      if (p.driverId !== held?.driverId && !replacement) throw Error('Select an eligible replacement returned by the server.');
      return request(bookingPath(p.bookingId,'decision'), 'POST', { decision:'APPROVE',
        ...(p.driverId !== held?.driverId ? { replacementVehicleId: replacement.vehicleId } : {}) });
    }
    case 'rejectBooking': return request(bookingPath(p.id,'decision'), 'POST', { decision:'REJECT', reason: p.reason });
    case 'reassignTrip': {
      const options = s.replacements;
      const pair = options?.bookingId === p.bookingId && options.resources.find(r => r.driverId === p.driverId);
      if (!pair || !options.currentAssignmentId) throw Error('Reload the eligible replacements before trying again.');
      return request(bookingPath(p.bookingId, 'reassign'), 'POST', { expectedAssignmentId: options.currentAssignmentId,
        replacementVehicleId: pair.vehicleId, emergency: s.bookings.find(b => b.id === p.bookingId).pickupAt - Date.now() < 120 * 60000, reason: p.reason?.trim() });
    }
    case 'saveQuotation': return request('/quotations' + (p.id ? '/' + p.id : ''), p.id ? 'PUT':'POST',
      { validUntil: instant(p.validUntil), terms: p.terms?.trim() }, p.id ? undefined : {bookingId: p.bookingId});
    case 'issueQuotation': return request('/quotations/' + p.id + '/issue', 'POST');
    case 'recordPO': {
      if (!(p.fileName instanceof File)) throw Error('Choose the Purchase Order PDF.');
      const q = approvedQuote(s,p.bookingId);
      return request('/purchase-orders', 'POST', multipart('metadata', {
        reference: p.reference, date: localDate(p.date), amount: Number(p.amount), remarks: p.remarks, quotationId: q?.id,
      }, { document: p.fileName }), {bookingId: p.bookingId});
    }
    case 'previewCharges':
    case 'confirmCharges': return request('/trips/' + tripFor(s,p.bookingId).id + '/charges/' +
      (operation === 'previewCharges' ? 'preview' : 'confirm'), 'POST', {
      tollFee: Number(p.toll), parkingFee: Number(p.parking), extraMinutes: Number(p.additionalServiceMinutes),
    });
    case 'generateInvoice': return request('/invoices', 'POST', undefined, { tripId: tripFor(s,p.bookingId).id });
    case 'generateReceipt': {
      if (!p.paymentConfirmed) throw Error('Confirm full external payment before issuing a receipt.');
      return request('/receipts', 'POST', { amountReceived: Number(p.amountReceived), paymentMethod: p.paymentMethod,
        paymentDate: instant(p.paymentDate), paymentReference: p.paymentReference || undefined, remarks: p.remarks || undefined }, {invoiceId:p.invoiceId});
    }
    case 'savePricing': {
      const c = categoryOf(s,p.category);
      if (!c || !String(p.rate).trim() || !Number.isFinite(Number(p.rate))) throw Error('Enter a valid rate.');
      return request('/vehicle-categories/' + c.apiId + '/pricing','PUT',{ratePerKm:Number(p.rate)});
    }
    case 'markRead': return request('/notifications/' + p.id + '/read','PUT');
    case 'markAllRead':
      for (const item of s.notifications.filter(n => !n.readBy.length)) await request('/notifications/' + item.id + '/read','PUT');
      return null;
    default: throw Error('This action is unavailable.');
  }
}
