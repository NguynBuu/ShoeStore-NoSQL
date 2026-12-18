import { apiQuery, apiRequest } from './apiClient';

export const productService = {
  list(query = {}, signal) {
    return apiRequest(apiQuery('/products', { ...query, sort: query.sort ?? 'newest', page: query.page ?? 1, size: query.size ?? 9 }), { signal });
  },
  filterOptions(signal) {
    return apiRequest('/products/filter-options', { signal });
  },
  facets(categoryId, signal) {
    return apiRequest(apiQuery('/products/facets', { categoryId }), { signal });
  },
  detail(id, signal) {
    return apiRequest('/products/' + encodeURIComponent(id), { signal });
  },
  related(id, limit = 4, signal) {
    return apiRequest(apiQuery('/products/' + encodeURIComponent(id) + '/related', { limit }), { signal });
  },
  home(signal) {
    return apiRequest('/home', { signal });
  },
  newArrivals(limit = 4, signal) {
    return apiRequest(apiQuery('/products/new-arrivals', { limit }), { signal });
  },
  featured(limit = 4, signal) {
    return apiRequest(apiQuery('/products/featured', { limit }), { signal });
  },
  bestSellers(limit = 4, signal) {
    return apiRequest(apiQuery('/products/best-sellers', { limit }), { signal });
  },
};
