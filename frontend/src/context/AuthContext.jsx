import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { authService } from '@/services/authService';
import { ApiError } from '@/services/ApiError';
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

  const updateProfile = useCallback(async (fields) => {
    const previous = getAccessToken();
    const { data, headers } = await authService.updateProfile(fields);
    if (getAccessToken() !== previous) throw new ApiError('UNAUTHORIZED', 'Phiên đăng nhập đã thay đổi.');
    const replacement = headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!replacement) {
      logout();
      throw new ApiError('UNAUTHORIZED', 'Thông tin đã lưu. Vui lòng đăng nhập lại để tiếp tục.');
    }
    saveAccessToken(replacement);
    setVerified({ token: replacement, user: data, error: null });
    return data;
  }, [logout]);

  const changePassword = useCallback(async (fields) => {
    const previous = getAccessToken();
    await authService.changePassword(fields);
    if (getAccessToken() === previous) logout();
  }, [logout]);

  const value = useMemo(() => ({
    user, loading, sessionError, retrySession,
    isAdmin: user?.role === 'ADMIN',
    isCustomer: user?.role === 'CUSTOMER',
    login, register: authService.register, logout, updateProfile, changePassword,
  }), [user, loading, sessionError, retrySession, login, logout, updateProfile, changePassword]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
