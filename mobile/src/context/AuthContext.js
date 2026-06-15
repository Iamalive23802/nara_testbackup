import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { api, getStoredToken, setStoredToken } from '../services/api';

function isAuthRejected(err) {
  const status = err?.response?.status;
  const message = String(err?.response?.data?.error || '');
  return status === 401 && /invalid|expired|missing/i.test(message);
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  const loadMe = useCallback(async (activeToken) => {
    const res = await api.get('/api/auth/me', {
      headers: { Authorization: `Bearer ${activeToken}` },
    });
    setUser(res.data.user);
    return res.data.user;
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await getStoredToken();
        if (!stored) return;
        if (!cancelled) setToken(stored);
        try {
          await loadMe(stored);
        } catch (err) {
          // Camera / gallery can restart the app; do not log out on transient network errors.
          if (isAuthRejected(err)) {
            await setStoredToken(null);
            if (!cancelled) {
              setToken(null);
              setUser(null);
            }
          }
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadMe]);

  React.useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' || booting || !token || user) return;
      loadMe(token).catch((err) => {
        if (isAuthRejected(err)) {
          setStoredToken(null);
          setToken(null);
          setUser(null);
        }
      });
    });
    return () => sub.remove();
  }, [booting, token, user, loadMe]);

  const applySession = useCallback(async (newToken, nextUser) => {
    await setStoredToken(newToken);
    setToken(newToken);
    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    await setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const checkMobile = useCallback(async (mobile) => {
    const res = await api.post('/api/auth/check-mobile', { mobile });
    return {
      exists: Boolean(res.data?.exists),
      hasPassword: Boolean(res.data?.has_password),
    };
  }, []);

  const sendOtp = useCallback(async (mobile) => {
    const res = await api.post('/api/auth/send-otp', { mobile });
    return res.data;
  }, []);

  const verifyOtp = useCallback(
    async (mobile, otp) => {
      const res = await api.post('/api/auth/verify-otp', { mobile, otp: String(otp).trim() });
      await applySession(res.data.token, res.data.user);
      return res.data.user;
    },
    [applySession]
  );

  /**
   * After Firebase verifies the SMS OTP on device, exchange idToken for app JWT.
   * Sends mobile for server-side cross-check (Indipix-style verify-firebase-otp).
   */
  const loginWithFirebasePhone = useCallback(
    async (mobile, idToken) => {
      const mobile10 = String(mobile || '').replace(/\D/g, '').slice(-10);
      const res = await api.post('/api/auth/verify-firebase-otp', {
        mobile: mobile10,
        idToken,
        firebaseIdToken: idToken,
      });
      await applySession(res.data.token, res.data.user);
      return res.data.user;
    },
    [applySession]
  );

  const fetchOtpConfig = useCallback(async () => {
    const res = await api.get('/api/auth/otp-config');
    return res.data;
  }, []);

  const loginPassword = useCallback(
    async (mobile, password) => {
      const res = await api.post('/api/auth/login', { mobile, password });
      await applySession(res.data.token, res.data.user);
      return res.data.user;
    },
    [applySession]
  );

  const setPassword = useCallback(
    async (password) => {
      const res = await api.post('/api/auth/set-password', { password });
      setUser(res.data.user);
      return res.data.user;
    },
    []
  );

  const refreshMe = useCallback(async () => {
    if (!token) return null;
    return loadMe(token);
  }, [token, loadMe]);

  const value = useMemo(
    () => ({
      token,
      user,
      booting,
      checkMobile,
      sendOtp,
      verifyOtp,
      loginWithFirebasePhone,
      fetchOtpConfig,
      loginPassword,
      setPassword,
      logout,
      refreshMe,
      applySession,
    }),
    [
      token,
      user,
      booting,
      checkMobile,
      sendOtp,
      verifyOtp,
      loginWithFirebasePhone,
      fetchOtpConfig,
      loginPassword,
      setPassword,
      logout,
      refreshMe,
      applySession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
