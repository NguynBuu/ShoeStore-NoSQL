import { SESSION_KEY, store } from './db';
import { ApiError } from './http';

// PROTOTYPE ONLY: the session stores just the user id (no credentials). The real backend will
// issue a signed JWT and enforce authorization server-side.

export function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeSession(userId) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ userId }));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function sessionUser() {
  const s = readSession();
  if (!s) return null;
  const user = store.db.users.find((u) => u._id === s.userId);
  if (!user || user.status !== 'ACTIVE') return null;
  return user;
}

export function requireUser(role) {
  const user = sessionUser();
  if (!user) throw new ApiError('UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục.');
  if (role && user.role !== role) throw new ApiError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.');
  return user;
}

export function toPublicUser(user) {
  const { passwordHash: _omit, ...rest } = user;
  return rest;
}
