import React, { useState } from 'react';
import { LuBell, LuCalendarDays, LuCarFront, LuFileText, LuIdCard, LuLink2, LuReceipt, LuRoute, LuUsers } from 'react-icons/lu';
import { useSession } from '../auth/session';
import { Card, Empty, ErrorState, Feedback, Loading, Pagination } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { go, notificationDestination } from '../routes/navigation';
import { dateTime } from '../utils/format';

const icons = { BOOKING:LuCalendarDays, ASSIGNMENT:LuLink2, TRIP:LuRoute, DRIVER:LuIdCard,
  VEHICLE:LuCarFront, ACCOUNT:LuUsers, CUSTOMER:LuUsers, QUOTATION:LuFileText, PURCHASE:LuFileText, INVOICE:LuReceipt, RECEIPT:LuReceipt };

export function NotificationList({ resource, onRead, onPick }) {
  const { api } = useSession();
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [read, setRead] = useState({});
  async function select(item) {
    if (pending) return;
    setPending(item.id);
    setError('');
    try {
      if (!item.read && !read[item.id]) {
        await api('/notifications/' + encodeURIComponent(item.id) + '/read', { method: 'PUT' });
        setRead((previous) => ({ ...previous, [item.id]: true }));
        onRead?.();
      }
      let destination = notificationDestination(item.targetRoute);
      const accountId = /^\/accounts\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i.exec(item.targetRoute || '')?.[1];
      if (!destination && accountId) {
        const { account } = await api('/accounts/' + accountId);
        const section = { CUSTOMER:'customers', DRIVER:'drivers', ADMIN:'admins' }[account.role];
        if (section) destination = section + '/' + accountId;
      }
      if (destination) {
        go(destination);
        onPick?.();
      } else if (item.targetRoute) {
        setError('This notification’s destination is unavailable.');
      }
    } catch (failure) { setError(failure.message); }
    finally { setPending(null); }
  }

  if (resource.loading) return <Loading label="Loading notifications" />;
  if (resource.error) return <ErrorState error={resource.error} retry={resource.reload} />;
  if (!resource.data.items.length) return <Empty title="No notifications" />;
  return <>{error && <Feedback error>{error}</Feedback>}<ul className="notes">{resource.data.items.map((item) => {
    const unread = !item.read && !read[item.id];
    const Icon = icons[item.type?.split('_')[0]] || LuBell;
    return <li key={item.id}><button type="button" className={unread ? 'unread' : undefined} disabled={Boolean(pending)} onClick={() => select(item)}>
      <span className="ico"><Icon aria-hidden /></span><span><strong>{item.title}</strong><span>{item.message}</span><small>{dateTime(item.createdAt)} · {item.type?.replaceAll('_',' ')} · {unread ? 'Unread' : 'Read'}</small></span>
    </button></li>;
  })}</ul></>;
}

export function Notifications({ onRead, feedback }) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const resource = useResource('/notifications', { page, size });
  return <Card title="Inbox" flush>
    <NotificationList resource={resource} onRead={() => { resource.reload(); onRead(); }} feedback={feedback} />
    {resource.data && <Pagination page={resource.data.page} size={resource.data.size} total={resource.data.total} onPage={setPage} onSize={(value) => { setSize(value); setPage(0); }} />}
  </Card>;
}
