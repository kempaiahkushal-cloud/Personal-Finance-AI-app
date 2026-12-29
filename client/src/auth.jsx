import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setToken, getToken } from './api.js';
import { setCurrency } from './lib.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false); // finished the initial token check

  // On mount: if a token exists, resolve the current user.
  useEffect(() => {
    (async () => {
      if (!getToken()) { setReady(true); return; }
      try {
        const me = await api.me();
        setCurrency(me.currency);
        setUser(me);
      } catch {
        setToken(null);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  // React to forced logouts fired by the api layer (expired token on any call).
  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('auth:logout', onLogout);
    return () => window.removeEventListener('auth:logout', onLogout);
  }, []);

  const login = useCallback(async (email, password) => {
    const { token, user: u } = await api.login({ email, password });
    setToken(token);
    setCurrency(u.currency);
    setUser(u);
    return u;
  }, []);

  const signup = useCallback(async (name, email, password) => {
    const { token, user: u } = await api.signup({ name, email, password });
    setToken(token);
    setCurrency(u.currency);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (patch) => {
    const u = await api.updateMe(patch);
    setCurrency(u.currency);
    setUser(u);
    return u;
  }, []);

  const value = { user, setUser, ready, login, signup, logout, updateProfile };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
