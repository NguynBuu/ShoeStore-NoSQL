import { adminList, adminRequest } from './adminApi';
import { apiQuery, apiRequest } from './apiClient';

export const reviewService = {
  productReviews(productId, query = {}, signal) {
    return apiRequest(apiQuery('/products/' + encodeURIComponent(productId) + '/reviews', { page: 1, size: 4, ...query }), { auth: true, signal });
  },
  async myContext(productId, signal) {
    const result = await apiRequest('/products/' + encodeURIComponent(productId) + '/reviews/me', { auth: true, signal });
    const codes = new Map(result.orders.map((order) => [order.orderId, order.orderCode]));
    return { ...result, mine: result.mine.map((review) => ({ ...review, orderCode: codes.get(review.orderId) })) };
  },
  create(body) {
    return apiRequest('/reviews', { auth: true, method: 'POST', body });
  },
  update(id, body) {
    return apiRequest('/reviews/' + encodeURIComponent(id), { auth: true, method: 'PUT', body });
  },
  remove(id) {
    return apiRequest('/reviews/' + encodeURIComponent(id), { auth: true, method: 'DELETE' });
  },
  adminList(query, signal) {
    return adminList('/reviews', { size: 8, ...query }, signal);
  },
  setStatus(id, status) {
    return adminRequest('/reviews/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: { status } });
  },
};
