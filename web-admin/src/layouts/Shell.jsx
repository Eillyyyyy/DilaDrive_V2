import React, { useEffect, useRef, useState } from 'react';
import { LuBell, LuChevronRight, LuLogOut, LuMenu, LuPanelLeft, LuSettings } from 'react-icons/lu';
import { useSession } from '../auth/session';
import { Confirm, Feedback } from '../components/ui';
import { go, navigation, titles } from '../routes/navigation';
import { roleLabel } from '../utils/format';
import { NotificationList } from '../pages/Notifications';

function Menu({ label, trigger, children, className = '' }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event) => { if (!root.current.contains(event.target)) setOpen(false); };
    const escape = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
        setOpen(false);
        button.current.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return <div className={'menu ' + className} ref={root}>
    <button ref={button} type="button" className="menu-btn" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{trigger}</button>
    {open && <div className="popover">{children(() => { setOpen(false); button.current.focus(); })}</div>}
  </div>;
}

export function Shell({ route, notes, unread, onRead, message, feedback, children }) {
  const { profile, logout } = useSession();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [desktop, setDesktop] = useState(() => matchMedia('(min-width: 861px)').matches);
  const menuButton = useRef(null);
  const sidebar = useRef(null);
  const initial = profile.fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const count = unread.data?.unreadCount;
  function closeSidebar() { setMobile(false); menuButton.current?.focus(); }

  useEffect(() => {
    const media = matchMedia('(min-width: 861px)');
    const change = () => { setDesktop(media.matches); if (media.matches) setMobile(false); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    if (mobile) sidebar.current?.querySelector('[aria-current=page], a')?.focus();
  }, [mobile]);

  return <div className={'shell' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobile-open' : '')}>
    <aside id="admin-sidebar" ref={sidebar} inert={!desktop && !mobile} onKeyDown={(e) => { if (e.key === 'Escape' && mobile) closeSidebar(); }}>
      <div className="brand"><span>D</span><strong>DilaDrive<small>Fadilah Transportation</small></strong></div>
      <nav aria-label="Main">{navigation.map(([group, links]) => <div className="nav-group" key={group}><p>{group}</p>
        {links.filter(([id]) => id !== 'admins' || profile.role === 'SUPER_ADMIN').map(([id, title, Icon]) => <a key={id} href={'#' + id}
          title={title} aria-label={title} aria-current={id === route ? 'page' : undefined} className={id === route ? 'on' : undefined}
          onClick={() => { if (mobile) closeSidebar(); }}><Icon aria-hidden /><span>{title}</span></a>)}</div>)}</nav>
      <button type="button" className="collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>
        <LuPanelLeft aria-hidden /><span>Collapse</span>
      </button>
    </aside>
    {mobile && <button type="button" className="scrim" aria-label="Close sidebar" onClick={closeSidebar} />}
    <div className="main">
      <header className="top">
        <button type="button" ref={menuButton} className="icon-btn hamburger" aria-label="Open menu" aria-controls="admin-sidebar" aria-expanded={mobile} onClick={() => setMobile(!mobile)}><LuMenu aria-hidden /></button>
        <div className="grow" />
        <Menu className="notification-menu" label={count == null ? 'Notifications' : 'Notifications, ' + count + ' unread'} trigger={<><LuBell aria-hidden />{count > 0 && <em>{count > 99 ? '99+' : count}</em>}</>}>{(close) => <div className="bell">
          <header><strong>Notifications</strong></header>
          <NotificationList resource={notes} onRead={onRead} onPick={close} feedback={feedback} />
          <a href="#notifications" className="link all" onClick={close}>View all notifications</a>
        </div>}</Menu>
        <Menu label="Profile menu" trigger={<><span className="avatar">{initial}</span><span className="who hide-s">{profile.fullName}<small>{roleLabel(profile.role)}</small></span></>}>{(close) => <div className="profile">
          <p><strong>{profile.fullName}</strong><small>{profile.email}</small><small>{roleLabel(profile.role)}</small></p>
          <button type="button" onClick={() => { close(); go('settings'); }}><LuSettings aria-hidden />Settings</button>
          <button type="button" onClick={() => { close(); setConfirm(true); }}><LuLogOut aria-hidden />Log out</button>
        </div>}</Menu>
      </header>
      <main className="content">
        <nav className="crumbs" aria-label="Breadcrumb"><a className="link" href="#dashboard">Home</a><LuChevronRight aria-hidden /><span aria-current="page">{titles[route]}</span></nav>
        <div className="page-head"><h1>{titles[route]}</h1></div>
        {message && <Feedback>{message}</Feedback>}
        {children}
      </main>
    </div>
    {confirm && <Confirm title="Log out?" label="Log out" onClose={() => setConfirm(false)} onConfirm={logout}>
      <p>You will need to sign in again to use the portal.</p>
    </Confirm>}
  </div>;
}
