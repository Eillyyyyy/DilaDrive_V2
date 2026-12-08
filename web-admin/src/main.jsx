import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SessionProvider, useSession } from './auth/session';
import { Button, Card, Empty, ErrorState, Loading } from './components/ui';
import { useResource } from './hooks/useResource';
import { useVisiblePolling } from './hooks/useVisiblePolling';
import { Shell } from './layouts/Shell';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { Notifications } from './pages/Notifications';
import { Accounts } from './pages/Accounts';
import { Vehicles } from './pages/Vehicles';
import { Pricing } from './pages/Pricing';
import { Bookings } from './pages/Bookings';
import { Calendar } from './pages/Calendar';
import { Assignments } from './pages/Assignments';
import { Trips } from './pages/Trips';
import { Documents } from './pages/Documents';
import { go, titles, useRoute } from './routes/navigation';
import { roleLabel } from './utils/format';
import './style.css';

function Portal() {
  const { api, profile } = useSession();
  const [route, recordId, documentId, sourceId] = useRoute().split('/');
  const unread = useResource('/notifications/unread-count');
  const notes = useResource('/notifications', { size: 6 });
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 6500);
    return () => clearTimeout(timer);
  }, [message]);

  function readNotice() { unread.reload(); notes.reload(); }
  // Refresh the unread badge every 60 seconds while the tab is visible. Replacing the value in place
  // avoids a loading flicker; the bell list reloads only when the count changed.
  useVisiblePolling(() => {
    api('/notifications/unread-count').then((latest) => {
      if (latest?.unreadCount !== unread.data?.unreadCount) notes.reload();
      unread.replace(latest);
    }, () => {});
  }, 60000);
  const restricted = route === 'admins' && profile.role !== 'SUPER_ADMIN';
  const accountRole = { customers: 'CUSTOMER', drivers: 'DRIVER', admins: 'ADMIN' }[route];
  return <Shell route={route} notes={notes} unread={unread} onRead={readNotice} feedback={setMessage} message={message}>
    {route === 'dashboard' ? <Dashboard notes={notes} onRead={readNotice} feedback={setMessage} /> :
      route === 'notifications' ? <Notifications onRead={readNotice} feedback={setMessage} /> :
      accountRole && !restricted ? <Accounts key={accountRole + ':' + (recordId || '')} role={accountRole} feedback={setMessage}
        recordId={recordId} onDeepClose={() => go(route)} /> :
      route === 'vehicles' ? <Vehicles key={recordId || 'list'} feedback={setMessage} recordId={recordId} onDeepClose={() => go('vehicles')} /> :
      route === 'pricing' ? <Pricing feedback={setMessage} /> :
      route === 'calendar' ? <Calendar feedback={setMessage} /> :
      route === 'bookings' ? <Bookings id={recordId} feedback={setMessage} onClose={() => go('bookings')} /> :
      route === 'assignments' ? <Assignments id={recordId} feedback={setMessage} onClose={() => go('assignments')} /> :
      route === 'trips' ? <Trips key={recordId || 'list'} id={recordId} feedback={setMessage} onClose={() => go('trips')} /> :
      route === 'quotations' || route === 'documents' ?
        <Documents key={recordId || 'QUOTATION'} type={recordId} id={documentId === 'new' ? null : documentId}
          create={documentId === 'new'} initialSource={sourceId} quotations={route === 'quotations'}
          navigate={(hash) => go(hash.slice(1))} feedback={setMessage} /> :
      route === 'settings' ? <Card title="Your profile"><dl className="facts">
        <div><dt>Full name</dt><dd>{profile.fullName}</dd></div>
        <div><dt>Email</dt><dd>{profile.email}</dd></div>
        <div><dt>Role</dt><dd>{roleLabel(profile.role)}</dd></div>
      </dl></Card> : <Card><Empty title={restricted ? 'Super Admin access required' : titles[route] + ' is not available yet'}>
        {restricted ? 'Your account cannot open this page.' : 'This module will be available in a later phase.'}
      </Empty></Card>}
  </Shell>;
}

function App() {
  const { profile, session, profileError, retryProfile, logout } = useSession();
  if (!session) return <Login />;
  if (!profile) return <main className="session-state"><Card title="Admin portal">
    {profileError ? <ErrorState error={profileError} retry={retryProfile} /> : <Loading label="Checking your session" />}
    <Button variant="ghost" onClick={logout}>Sign out</Button>
  </Card></main>;
  return <Portal key={session.accountId} />;
}

createRoot(document.getElementById('root')).render(<SessionProvider><App /></SessionProvider>);
