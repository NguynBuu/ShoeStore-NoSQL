import { ApiError } from './ApiError';

export { ApiError };

const LATENCY = 260;

/** Simulates an asynchronous request for the browser demo services. */
export function request(fn, ms = LATENCY) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(structuredClone(fn()));
      } catch (e) {
        if (e instanceof ApiError) reject(e);
        else {
          console.error(e);
          reject(new ApiError('UNKNOWN', 'Đã có lỗi xảy ra, vui lòng thử lại.'));
        }
      }
    }, ms);
  });
}

export function paginate(items, page = 1, size = 10) {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), totalPages);
  return {
    content: items.slice((current - 1) * size, current * size),
    page: current,
    size,
    totalElements: items.length,
    totalPages,
  };
}

export const nowIso = () => new Date().toISOString();

export function inDateRange(iso, from, to) {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (from && t < new Date(`${from}T00:00:00`).getTime()) return false;
  if (to && t > new Date(`${to}T23:59:59.999`).getTime()) return false;
  return true;
}
