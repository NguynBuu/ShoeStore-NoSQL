const KEY = 'shoestore.auth.v2';
const listeners = new Set();
let timer;

function expiresAt(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(payload));
    return Number.isFinite(exp) ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function read() {
  try {
    const saved = localStorage.getItem(KEY);
    localStorage.removeItem('shoestore.session.v1');
    if (saved && expiresAt(saved) > Date.now()) return saved;
    localStorage.removeItem(KEY);
  } catch {
    // Storage can be disabled by the browser. Keep a session in memory in that case.
  }
  return null;
}

let token = read();

function scheduleExpiry() {
  clearTimeout(timer);
  if (!token) return;
  const remaining = expiresAt(token) - Date.now();
  if (remaining <= 0) clearAccessToken(token);
  else timer = setTimeout(scheduleExpiry, Math.min(remaining, 2147483647));
}

function update(next) {
  if (next === token) return;
  token = next;
  scheduleExpiry();
  listeners.forEach((listener) => listener());
}

export function getAccessToken() {
  return token;
}

export function subscribeSession(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function saveAccessToken(next) {
  if (expiresAt(next) <= Date.now()) throw new Error('Phiên đăng nhập đã hết hạn.');
  try { localStorage.setItem(KEY, next); } catch { /* memory session */ }
  update(next);
}

export function clearAccessToken(expected) {
  if (expected !== undefined && expected !== token) return;
  try {
    const stored = localStorage.getItem(KEY);
    if (expected !== undefined && stored && stored !== expected) {
      update(read());
      return;
    }
    localStorage.removeItem(KEY);
  } catch { /* memory session */ }
  update(null);
}

scheduleExpiry();
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || event.key === null) update(read());
  });
}
