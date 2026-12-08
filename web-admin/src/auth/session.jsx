import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, createClient } from '../api/client';

const KEY = 'diladrive.admin.session.v1';
const Session = createContext(null);
export const isAdmin = (role) => role === 'ADMIN' || role === 'SUPER_ADMIN';

function savedSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY));
    return typeof value?.token === 'string' && Number.isFinite(value.expiresAt) ? value : null;
  } catch { return null; }
}

function persist(value) {
  try {
    if (value) sessionStorage.setItem(KEY, JSON.stringify(value));
    else sessionStorage.removeItem(KEY);
  } catch { /* Session storage may be disabled. */ }
}

export function SessionProvider({ children }) {
  const [session, setSession] = useState(savedSession);
  const [profile, setProfile] = useState(null);
  const [message, setMessage] = useState('');
  const [profileError, setProfileError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const current = useRef(session);

  function clear(expected, reason = '') {
    if (current.current !== expected) return;
    current.current = null;
    persist(null);
    setSession(null);
    setProfile(null);
    setProfileError(null);
    setMessage(reason);
  }

  const api = useMemo(() => createClient({
    token: session?.token,
    onUnauthorized: () => clear(session, 'Your session has ended. Sign in again.'),
  }), [session]);

  useEffect(() => {
    if (!session) return;
    const remaining = session.expiresAt - Date.now();
    const expired = () => clear(session, 'Your session has expired. Sign in again.');
    if (remaining <= 0) { expired(); return; }
    const timer = setTimeout(expired, remaining);
    const controller = new AbortController();
    api('/accounts/me', { signal: controller.signal }).then(({ account }) => {
      if (controller.signal.aborted || current.current !== session) return;
      if (!isAdmin(account?.role) || account.status !== 'ACTIVE' || account.id !== session.accountId) {
        clear(session, 'This account cannot access the Admin portal.');
        return;
      }
      setProfile(account);
    }).catch((error) => {
      if (controller.signal.aborted || current.current !== session) return;
      if (error.status === 403 || error.status === 404) clear(session, 'This account cannot access the Admin portal.');
      else setProfileError(error);
    });
    return () => { clearTimeout(timer); controller.abort(); };
  }, [api, session, attempt]);

  async function login(credentials) {
    const result = await createClient()('/auth/login', { method: 'POST', body: credentials });
    if (!isAdmin(result.role)) {
      if (result.accessToken) void createClient({ token: result.accessToken })('/auth/logout', { method: 'POST' }).catch(() => {});
      throw new ApiError(403, { detail: 'This account cannot access the Admin portal.' });
    }
    if (!result.accessToken || !result.accountId || result.tokenType?.toLowerCase() !== 'bearer' || !Number.isFinite(result.expiresIn) || result.expiresIn <= 0) {
      throw new Error('The server returned an invalid session.');
    }
    const next = { token: result.accessToken, accountId: result.accountId, expiresAt: Date.now() + result.expiresIn * 1000 };
    current.current = next;
    persist(next);
    setMessage('');
    setSession(next);
  }

  function logout() {
    const request = api('/auth/logout', { method: 'POST' });
    clear(session);
    void request.catch((error) => {
      if (!current.current && error.status !== 401) setMessage('Signed out locally. The server could not confirm logout.');
    });
  }

  return <Session.Provider value={{ api, profile, session, message, profileError, login, logout, retryProfile: () => {
    setProfileError(null);
    setAttempt((value) => value + 1);
  } }}>{children}</Session.Provider>;
}

export const useSession = () => useContext(Session);
