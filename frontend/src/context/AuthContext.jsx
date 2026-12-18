import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { authService } from '@/services/authService';
import { clearAccessToken, getAccessToken, saveAccessToken, subscribeSession } from '@/services/jwtSession';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const token = useSyncExternalStore(subscribeSession, getAccessToken, getAccessToken);
  const [verified, setVerified] = useState({ token: null, user: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const loading = !!token && token !== verified.token;
  const user = token && verified.token === token ? verified.user : null;
  const sessionError = token && verified.token === token ? verified.error : null;

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    authService.currentUser(controller.signal).then(
      (principal) => {
        if (!controller.signal.aborted && getAccessToken() === token) setVerified({ token, user: principal, error: null });
      },
      (error) => {
        if (!controller.signal.aborted && getAccessToken() === token) setVerified({ token, user: null, error });
      },
    );
    return () => controller.abort();
  }, [token, attempt]);

  const login = useCallback(async (email, password) => {
    const result = await authService.login(email, password);
    saveAccessToken(result.accessToken);
    setVerified({ token: result.accessToken, user: result.user, error: null });
    return result.user;
  }, []);

  const logout = useCallback(() => {
    clearAccessToken();
    setVerified({ token: null, user: null, error: null });
  }, []);

  const retrySession = useCallback(() => {
    setVerified({ token: null, user: null, error: null });
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(() => ({
    user, loading, sessionError, retrySession,
    isAdmin: user?.role === 'ADMIN',
    isCustomer: user?.role === 'CUSTOMER',
    login, register: authService.register, logout,
  }), [user, loading, sessionError, retrySession, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
