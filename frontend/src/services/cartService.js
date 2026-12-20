import { apiRequest } from './apiClient';

const itemPath = (productId, sku) => '/cart/items/' + encodeURIComponent(productId) + '/' + encodeURIComponent(sku);

export const cartService = {
  get(signal) {
    return apiRequest('/cart', { auth: true, signal });
  },
  add(productId, sku, quantity) {
    return apiRequest('/cart/items', { auth: true, method: 'POST', body: { productId, sku, quantity } });
  },
  setQuantity(productId, sku, quantity) {
    return apiRequest(itemPath(productId, sku), { auth: true, method: 'PUT', body: { quantity } });
  },
  remove(productId, sku) {
    return apiRequest(itemPath(productId, sku), { auth: true, method: 'DELETE' });
  },
};
