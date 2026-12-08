/**
 * Operations the Admin Web needs from a backend. This is a frontend contract, not the REST API.
 * Endpoint paths, verbs and DTO field names are deliberately absent: the backend source and
 * the Phase 5 report were not supplied, so nothing here is mapped yet.
 */
export const ADMIN_OPERATIONS = {
  verifyCustomer: { useCase: 'Supporting: Customer verification', input: ['id'] },
  rejectCustomer: { useCase: 'Supporting: Customer verification', input: ['id', 'reason'] },
  setCustomerActive: { useCase: 'Account management', input: ['id', 'active'] },
  saveAdmin: { useCase: 'Admin account management', input: ['id?', 'name', 'email', 'role', 'active'] },
  saveDriver: { useCase: 'Driver account management', input: ['id?', 'name', 'email', 'phone', 'ic', 'icFile', 'licenceNumber', 'licenceFile', 'licenceExpiry', 'active', 'vehicleMode'] },
  setDriverActive: { useCase: 'Driver account management', input: ['id', 'active'] },
  saveVehicle: { useCase: 'UC005 / UC007', input: ['id?', 'plate', 'brand', 'model', 'category', 'pax', 'luggage', 'roadtaxFile', 'roadtaxExpiry', 'status', 'driverId?'] },
  confirmBooking: { useCase: 'UC012 + UC013 (one atomic operation)', input: ['bookingId', 'driverId'] },
  rejectBooking: { useCase: 'Supporting: reject booking', input: ['id', 'reason'] },
  reassignTrip: { useCase: 'UC014', input: ['bookingId', 'driverId', 'reason'] },
  saveQuotation: { useCase: 'UC019', input: ['id?', 'bookingId', 'validUntil', 'terms'] },
  issueQuotation: { useCase: 'UC019', input: ['id'] },
  recordPO: { useCase: 'UC021', input: ['bookingId', 'reference', 'date', 'amount', 'fileName', 'remarks'] },
  confirmCharges: { useCase: 'Supporting: final charge confirmation', input: ['bookingId', 'toll', 'parking', 'additionalServiceMinutes'] },
  generateInvoice: { useCase: 'UC022', input: ['bookingId'] },
  generateReceipt: { useCase: 'Receipt (added requirement)', input: ['invoiceId', 'paymentConfirmed'] },
  savePricing: { useCase: 'UC025', input: ['rates'] },
  markRead: { useCase: 'UC024', input: ['id'] },
  markAllRead: { useCase: 'UC024', input: [] },
};
