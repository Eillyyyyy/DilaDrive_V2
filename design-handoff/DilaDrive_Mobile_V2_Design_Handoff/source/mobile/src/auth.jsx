import React, { useState } from 'react';
import { LuCar, LuMail, LuLock, LuTriangleAlert, LuCircleCheck, LuChevronLeft, LuUser, LuBuilding2, LuPhone, LuMapPin, LuIdCard, LuFlaskConical } from 'react-icons/lu';
import { useData, useStore, act } from '../../web-admin/src/store.js';
import { Btn, Banner, Field, TextInput, Header, useNav } from './ui.jsx';

export const MOCK_PASSWORD = 'demo1234';
export const MOCK_ACCOUNTS = [['aisyah@example.com', 'Customer, verified Individual, upcoming trip'], ['travel@nusantara.example.com', 'Customer, verified Corporate'], ['priya@example.com', 'Customer, pending verification'], ['hafizah@example.com', 'Customer, rejected'], ['driver3@example.com', 'Driver with an assigned trip'], ['driver4@example.com', 'Driver with a trip in progress'], ['driver12@example.com', 'Driver without trips'], ['driver13@example.com', 'Driver, inactive'], ['admin@example.com', 'Admin (blocked on mobile)']];

export function Login({ onLogin, err: err0 = null, busy: busy0 = false, email: em0 = '', fe: fe0 = {} }) {
  const s = useData(), { preview } = useStore(), nav = useNav();
  const [email, setEmail] = useState(em0), [pw, setPw] = useState(em0 ? 'demo1234' : ''), [busy, setBusy] = useState(busy0), [err, setErr] = useState(err0 ? { kind: err0 } : null), [fe, setFe] = useState(fe0), [demo, setDemo] = useState(false);
  const submit = () => {
    const f = {}; if (!/^\S+@\S+\.\S+$/.test(email.trim())) f.email = 'Enter a valid email address.'; if (!pw) f.pw = 'Enter your password.';
    setFe(f); setErr(null); if (Object.keys(f).length) return;
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      if (preview === 'error') return setErr({ kind: 'conn' });
      const e = email.trim().toLowerCase(), hit = [['CUSTOMER', s.customers], ['DRIVER', s.drivers], ['ADMIN', s.admins]].map(([role, list]) => [role, list.find((x) => x.email.toLowerCase() === e)]).find(([, x]) => x);
      if (!hit || pw !== MOCK_PASSWORD) return setErr({ kind: 'cred' });
      if (hit[0] === 'ADMIN') return setErr({ kind: 'admin' });
      if (!hit[1].active) return setErr({ kind: 'inactive' });
      onLogin({ role: hit[0], id: hit[1].id });
    }, 700);
  };
  return (
    <div className="m-login">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 26 }}>
        <div style={{ width: 76, height: 76, borderRadius: 22, background: 'var(--m-primary)', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 8px 20px rgb(0 43 65 / .22)', fontSize: 40 }}><LuCar aria-hidden /></div>
        <h1 style={{ marginTop: 16, fontSize: 30, fontWeight: 700, color: 'var(--m-primary)' }}>DilaDrive</h1>
        <div className="m-muted">Transport Management System</div>
      </div>
      <h2 style={{ fontSize: 24, fontWeight: 700 }}>Welcome back</h2>
      <p className="m-muted" style={{ margin: '2px 0 18px' }}>Sign in to continue</p>
      {err && <div style={{ marginBottom: 14 }}><Banner tone={err.kind === 'cred' || err.kind === 'conn' ? 'red' : 'amber'} icon={LuTriangleAlert} action={err.kind === 'conn' ? <button onClick={submit}>Retry</button> : null}>
        {{ conn: 'Cannot reach DilaDrive. Check your connection and try again.', cred: 'Incorrect email or password.', inactive: 'This account is inactive. Contact Fadilah Transportation.', admin: 'Admin accounts sign in on the web portal, not in this app.' }[err.kind]}</Banner></div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="Email" error={fe.email}><TextInput icon={LuMail} value={email} onChange={setEmail} placeholder="you@example.com" inputMode="email" autoComplete="off" /></Field>
        <Field label="Password" error={fe.pw}><TextInput icon={LuLock} password value={pw} onChange={setPw} placeholder="Password" autoComplete="off" /></Field>
      </div>
      <Btn style={{ marginTop: 20 }} disabled={busy} onClick={submit}>{busy ? <><span className="m-spin" />Signing in</> : 'Sign In'}</Btn>
      <p style={{ marginTop: 22, textAlign: 'center' }} className="m-muted">New here? <button className="m-link" style={{ fontSize: 16 }} onClick={() => nav.push('register')}>Create Customer Account</button></p>
      <div style={{ marginTop: 22 }}>
        <button className="m-link" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: 'var(--m-muted)' }} onClick={() => setDemo(!demo)}><LuFlaskConical aria-hidden />Mock accounts for this prototype</button>
        {demo && <div className="m-card" style={{ marginTop: 8, padding: 12 }}><p className="m-hint" style={{ marginBottom: 6 }}>Password for all: <b>{MOCK_PASSWORD}</b>. Not real credentials.</p>{MOCK_ACCOUNTS.map(([e, d]) => <button key={e} style={{ display: 'block', width: '100%', padding: '6px 0', fontSize: 13.5 }} onClick={() => { setEmail(e); setPw(MOCK_PASSWORD); setErr(null); }}><b>{e}</b><br /><span className="m-muted">{d}</span></button>)}</div>}
      </div>
      <p className="m-proto" style={{ marginTop: 18 }}>Prototype · mock data · no real sign-in</p>
    </div>
  );
}

export function Register({ type: t0 = 'INDIVIDUAL', bad = false }) {
  const nav = useNav(), { busy } = useStore();
  const [type, setType] = useState(t0), [v, setV] = useState({ name: '', email: '', phone: '', password: '', confirm: '', company: '', regNo: '', address: '', contact: '' }), [e, setE] = useState(bad ? { name: 'Enter the full name.', email: 'Enter a valid email address.', phone: 'Enter a valid phone number.', password: 'Use at least 8 characters.' } : {});
  const set = (k) => (val) => { setV((x) => ({ ...x, [k]: val })); setE((x) => ({ ...x, [k]: undefined })); };
  const submit = async () => {
    const local = {};
    if (v.password.length < 8) local.password = 'Use at least 8 characters.';
    if (v.confirm !== v.password) local.confirm = 'Passwords do not match.';
    const corp = type === 'CORPORATE';
    if (Object.keys(local).length) { setE(local); return; }
    const r = await act('registerCustomer', { type, name: v.name, email: v.email, phone: v.phone, company: corp ? { name: v.company, regNo: v.regNo, address: v.address, contact: v.contact } : null }, null, { role: 'GUEST' });
    const f = { ...(r.fields || {}), ...local };
    if (corp) { f.company = f.company_name; f.address = f.company_address; f.contact = f.company_contact; }
    setE(f);
    if (r.ok) nav.replace('registered', { type });
  };
  const corp = type === 'CORPORATE';
  return (<>
    <Header title="Create account" sub="Customer registration" />
    <div className="m-scroll">
      <div className="m-seg" role="group" aria-label="Account type"><button aria-pressed={!corp} onClick={() => setType('INDIVIDUAL')}>Individual</button><button aria-pressed={corp} onClick={() => setType('CORPORATE')}>Corporate</button></div>
      {corp && <Banner tone="blue">Corporate accounts need Admin verification before the first booking. No documents are required.</Banner>}
      {corp && <Field label="Company name" error={e.company}><TextInput icon={LuBuilding2} value={v.company} onChange={set('company')} /></Field>}
      {corp && <Field label="Company registration number" optional><TextInput icon={LuIdCard} value={v.regNo} onChange={set('regNo')} /></Field>}
      {corp && <Field label="Company address" error={e.address}><TextInput icon={LuMapPin} value={v.address} onChange={set('address')} /></Field>}
      {corp && <Field label="Contact person" error={e.contact}><TextInput icon={LuUser} value={v.contact} onChange={set('contact')} /></Field>}
      <Field label={corp ? 'Your full name' : 'Full name'} error={e.name}><TextInput icon={LuUser} value={v.name} onChange={set('name')} /></Field>
      <Field label="Email" error={e.email}><TextInput icon={LuMail} value={v.email} onChange={set('email')} inputMode="email" /></Field>
      <Field label="Phone number" error={e.phone} hint="For example 012-345 6789"><TextInput icon={LuPhone} value={v.phone} onChange={set('phone')} inputMode="tel" /></Field>
      <Field label="Password" error={e.password}><TextInput icon={LuLock} password value={v.password} onChange={set('password')} /></Field>
      <Field label="Confirm password" error={e.confirm}><TextInput icon={LuLock} password value={v.confirm} onChange={set('confirm')} /></Field>
      <Btn disabled={busy} onClick={submit}>Create account</Btn>
      <p className="m-hint" style={{ textAlign: 'center' }}>Prototype only: the password is checked but never stored.</p>
    </div>
  </>);
}
export function Registered({ type }) {
  const nav = useNav();
  return <div className="m-center success"><LuCircleCheck aria-hidden /><h2 style={{ fontSize: 22 }}>Registration submitted</h2><p className="m-muted">Your {type === 'CORPORATE' ? 'Corporate' : 'Individual'} account is <b>Pending</b>. Fadilah Transportation will review it. You can sign in now, but you can book only after it is verified.</p><Btn onClick={() => nav.reset('login')}>Back to Sign In</Btn></div>;
}
