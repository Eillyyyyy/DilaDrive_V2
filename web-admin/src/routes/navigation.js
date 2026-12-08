import { useSyncExternalStore } from 'react';
import { LuLayoutDashboard, LuCalendarDays, LuClipboardList, LuUsers, LuIdCard, LuCarFront, LuLink2, LuRoute, LuFileText, LuFolderOpen, LuTags, LuShieldCheck, LuSettings } from 'react-icons/lu';

export const navigation = [
  ['Overview', [['dashboard', 'Dashboard', LuLayoutDashboard], ['calendar', 'Booking Calendar', LuCalendarDays]]],
  ['Operations', [['bookings', 'Bookings', LuClipboardList], ['assignments', 'Assignments', LuLink2], ['trips', 'Trips', LuRoute]]],
  ['Management', [['customers', 'Customers', LuUsers], ['drivers', 'Drivers', LuIdCard], ['vehicles', 'Vehicles', LuCarFront]]],
  ['Business', [['quotations', 'Quotations', LuFileText], ['documents', 'Business Documents', LuFolderOpen], ['pricing', 'Pricing', LuTags]]],
  ['Administration', [['admins', 'Admin Accounts', LuShieldCheck], ['settings', 'Settings', LuSettings]]],
];

export const titles = Object.fromEntries([...navigation.flatMap(([, items]) => items.map(([id, label]) => [id, label])), ['notifications', 'Notifications']]);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const recordRoutes = ['bookings','trips','assignments','customers','drivers','vehicles','admins'];
const documentTypes = ['QUOTATION','PURCHASE_ORDER','INVOICE','RECEIPT'];
const valid = (route) => {
  if (typeof route !== 'string') return false;
  if (Object.hasOwn(titles, route)) return true;
  const [page, type, id, source, ...extra] = route.split('/');
  if (recordRoutes.includes(page)) return id == null && uuid.test(type);
  if (page !== 'documents' || !documentTypes.includes(type) || extra.length) return false;
  return id == null || (id === 'new' ? source == null || uuid.test(source) : source == null && uuid.test(id));
};
const read = () => {
  const hash = location.hash.slice(1);
  return valid(hash) ? hash : 'dashboard';
};
const listen = (callback) => {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
};
export const useRoute = () => useSyncExternalStore(listen, read);
export const go = (route) => { if (valid(route)) location.hash = route; };
export function notificationDestination(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) return null;
  const route = path.slice(1);
  const [kind, id, extra] = route.split('/');
  const aliases = {
    quotations: 'QUOTATION', 'purchase-orders': 'PURCHASE_ORDER', invoices: 'INVOICE', receipts: 'RECEIPT',
  };
  if (!extra && Object.hasOwn(aliases,kind) && uuid.test(id)) return 'documents/' + aliases[kind] + '/' + id;
  if (kind === 'business-documents') {
    const mapped = 'documents/' + id + '/' + extra;
    return route.split('/').length === 3 && valid(mapped) && uuid.test(extra) ? mapped : null;
  }
  return recordRoutes.includes(kind) && valid(route) && uuid.test(id) ? route : null;
}
