import { buildSeed } from '@/data/seed';
import { ApiError } from './http';

const DB_KEY = 'shoestore.db.v1';
const CLIENT_KEY = 'shoestore.client.v1';
export const SESSION_KEY = 'shoestore.session.v1';

let db;
let client;
let version = 0;
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    const rawClient = localStorage.getItem(CLIENT_KEY);
    if (raw && rawClient) {
      db = JSON.parse(raw);
      client = JSON.parse(rawClient);
      return;
    }
  } catch {
    // corrupted storage — fall through and reseed
  }
  const seed = buildSeed();
  db = seed.db;
  client = seed.client;
  persist();
}

function persist() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    localStorage.setItem(CLIENT_KEY, JSON.stringify(client));
  } catch {
    throw new ApiError('STORAGE_FULL', 'Bộ nhớ trình duyệt đã đầy. Hãy dùng ảnh dung lượng nhỏ hơn hoặc khôi phục dữ liệu mẫu.');
  }
}

load();

/** Stores demo records in the browser for the mock service layer. */
export const store = {
  get db() {
    return db;
  },
  get client() {
    return client;
  },
};

export function notify() {
  version++;
  listeners.forEach((l) => l());
}

export function commit() {
  persist();
  notify();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getVersion() {
  return version;
}

export function resetDemoData() {
  const seed = buildSeed();
  db = seed.db;
  client = seed.client;
  localStorage.removeItem(SESSION_KEY);
  commit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY || e.key === CLIENT_KEY) {
      load();
      notify();
    } else if (e.key === SESSION_KEY) notify();
  });
}
