import React, { useState } from 'react';
import { LuCarFront, LuEye, LuEyeOff, LuLockKeyhole, LuMail } from 'react-icons/lu';
import { Button, Feedback, Field } from '../components/ui';
import { useSession } from '../auth/session';

export function Login() {
  const { login, message } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const next = {};
    if (!email.trim()) next.email = 'Enter your email address.';
    else if (!event.currentTarget.elements.email.validity.valid) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    setError('');
    if (Object.keys(next).length) return;
    setBusy(true);
    try { await login({ email: email.trim(), password }); }
    catch (failure) { setError(failure.status === 401 ? 'Incorrect email or password.' : failure.message); }
    finally { setPassword(''); setBusy(false); }
  }

  return <main className="login">
    <div className="login-layout">
      <header className="login-brand">
        <span className="login-logo"><LuCarFront aria-hidden /></span>
        <p className="login-title">DilaDrive</p>
        <p className="login-subtitle">Transport Management System</p>
      </header>
      <form noValidate onSubmit={submit} aria-labelledby="admin-login-title" aria-describedby="admin-login-description">
        <div>
          <h1 id="admin-login-title">Admin Login</h1>
          <p id="admin-login-description" className="login-description">Sign in to access your dashboard.</p>
        </div>
        <Field label="Email Address" error={errors.email}>{(props) => <div className="login-input">
          <LuMail aria-hidden />
          <input {...props} name="email" type="email" autoComplete="username" required value={email}
            placeholder="Enter your email address"
            onChange={(e) => { setEmail(e.target.value); setErrors({ ...errors, email: '' }); }} />
        </div>}</Field>
        <Field label="Password" error={errors.password}>{(props) => <div className="login-input login-password">
          <LuLockKeyhole aria-hidden />
          <input {...props} name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required value={password}
            placeholder="Enter your password"
            onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: '' }); }} />
          <button type="button" className="icon-btn" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
            {visible ? <LuEyeOff aria-hidden /> : <LuEye aria-hidden />}
          </button>
        </div>}</Field>
        {(error || message) && <Feedback error>{error || message}</Feedback>}
        <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</Button>
      </form>
      <footer className="login-copyright">© 2026 DilaDrive Transport Management System</footer>
    </div>
  </main>;
}
