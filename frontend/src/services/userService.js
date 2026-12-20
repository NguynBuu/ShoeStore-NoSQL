import { adminList, adminRequest } from './adminApi';

export const userService = {
  list(query, signal) {
    return adminList('/users', { size: 8, ...query }, signal);
  },
  get(id, signal) {
    return adminRequest('/users/' + encodeURIComponent(id), { signal });
  },
  setStatus(id, status) {
    return adminRequest('/users/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: { status } });
  },
};
