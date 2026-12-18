import { apiRequest } from './apiClient';

export const categoryService = {
  listPublic(signal) {
    return apiRequest('/categories', { signal });
  },
  getPublic(id, signal) {
    return apiRequest('/categories/' + encodeURIComponent(id), { signal });
  },
};
