import { apiQuery, apiRequest } from './apiClient';

export function adminRequest(path, options = {}) {
  return apiRequest('/admin' + path, { ...options, auth: true });
}

export function adminList(path, query, signal) {
  return adminRequest(apiQuery(path, query), { signal });
}

// Retrieve all pages for dropdown options and aggregate counters only.
export async function adminAll(path, query, signal) {
  const rows = [];
  let page = 1;
  let result;
  do {
    result = await adminList(path, { ...query, page, size: 100 }, signal);
    rows.push(...result.content);
    page++;
  } while (page <= result.totalPages);
  return rows;
}
