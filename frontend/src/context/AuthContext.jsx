import { createContext, useContext, useMemo } from 'react';
import { authService } from '@/services/authService';
import { useDbVersion } from '@/hooks/useAsync';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const version = useDbVersion();
  // Re-derive the principal whenever the store or session changes (profile edits, locking, logout).
  const user = useMemo(() => authService.currentUser(), [version]);
  const value = useMemo(
    () => ({
      user,
      isAdmin: user?.role === 'ADMIN',
      isCustomer: user?.role === 'CUSTOMER',
      login: authService.login,
      register: authService.register,
      logout: authService.logout,
    }),
    [user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
