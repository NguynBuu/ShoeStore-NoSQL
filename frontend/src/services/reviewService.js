import { apiQuery, apiRequest } from './apiClient';

export const reviewService = {
  productReviews(productId, query = {}, signal) {
    return apiRequest(apiQuery('/products/' + encodeURIComponent(productId) + '/reviews', { page: 1, size: 4, ...query }), { auth: true, signal });
  },
};
