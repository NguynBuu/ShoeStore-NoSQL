import { adminAll, adminList, adminRequest } from './adminApi';
import { apiRequest } from './apiClient';

export const categoryService = {
  listPublic(signal) {
    return apiRequest('/categories', { signal });
  },
  getPublic(id, signal) {
    return apiRequest('/categories/' + encodeURIComponent(id), { signal });
  },
  adminList(query, signal) {
    return adminList('/categories', { size: 5, ...query }, signal);
  },
  adminAll(signal) {
    return adminAll('/categories', {}, signal);
  },
  create(body) {
    return adminRequest('/categories', { method: 'POST', body });
  },
  update(id, body) {
    return adminRequest('/categories/' + encodeURIComponent(id), { method: 'PUT', body });
  },
  setStatus(id, status) {
    return adminRequest('/categories/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: { status } });
  },
};
