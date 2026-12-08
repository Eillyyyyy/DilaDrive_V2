import React from 'react';
import { LuBell, LuCalendarCheck, LuFileText, LuRoute, LuUserCheck, LuRepeat, LuReceipt, LuCheckCheck } from 'react-icons/lu';
import { useData, act } from '../../web-admin/src/store.js';
import { ago } from '../../web-admin/src/ui/format.js';
import { Header, Empty, Btn, useNav } from './ui.jsx';

const ICON = { BOOKING: LuCalendarCheck, QUOTATION: LuFileText, TRIP: LuRoute, REGISTRATION: LuUserCheck, REASSIGNMENT: LuRepeat, INVOICE: LuReceipt, RECEIPT: LuReceipt };
/** Deep link: notification target string -> screen. */
export function openTarget(nav, role, target = '') {
  const [kind, id] = target.split(/-(.+)/);
  if (role === 'CUSTOMER') {
    if (kind === 'booking') return nav.push('bookingDetail', { id });
    if (kind === 'quotation') return nav.push('quotation', { id });
    if (kind === 'invoice' || kind === 'receipt') return nav.push('document', { kind, id });
    if (kind === 'customer') return nav.tab('profile');
    return nav.tab('bookings');
  }
  if (kind === 'trip') return nav.push('dtrip', { id });
  return nav.tab('dtrips');
}
export function Notifications({ me, session }) {
  const s = useData(), nav = useNav();
  const mine = s.notifications.filter((n) => n.to.role === session.role && n.to.id === me.id);
  const unread = mine.filter((n) => !n.readBy.includes(me.id)).length;
  const open = async (n) => { if (!n.readBy.includes(me.id)) await act('markRead', { id: n.id }, null, session); openTarget(nav, session.role, n.target); };
  return (<>
    <Header title="Notifications" back={false} right={unread > 0 ? <button className="m-link" onClick={() => act('markAllRead', {}, 'All notifications marked as read.', session)}><LuCheckCheck style={{ verticalAlign: -4 }} /> Mark all read</button> : null} />
    {mine.length === 0 ? <Empty icon={LuBell} title="No notifications" text="Updates about your bookings and trips appear here." /> :
      <div className="m-scroll"><div className="m-card flush m-list">{mine.map((n) => { const I = ICON[n.type] || LuBell, un = !n.readBy.includes(me.id); return (
        <button key={n.id} className="m-note" onClick={() => open(n)} aria-label={`${un ? 'Unread. ' : ''}${n.title}`}>
          <span className="ic" style={{ width: 44, height: 44, borderRadius: 99, background: 'var(--m-soft)', color: 'var(--m-primary)', display: 'grid', placeItems: 'center', fontSize: 20, flex: 'none' }}><I aria-hidden /></span>
          <span className="m-grow"><span className="m-strong" style={{ display: 'block' }}>{n.title}</span><span className="m-muted m-small" style={{ display: 'block' }}>{n.desc}</span><span className="m-hint">{ago(n.at, s.now)}</span></span>{un && <span className="m-unread" aria-hidden />}</button>); })}</div></div>}
  </>);
}
