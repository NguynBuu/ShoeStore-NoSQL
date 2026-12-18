import { PHONE_RE } from '@/utils/validation';
import { apiQuery, apiRequest } from './apiClient';

export function validateAddress(a) {
  const e = {};
  if (!a.recipientName.trim()) e.recipientName = 'Vui lòng nhập họ tên người nhận';
  if (!a.phone.trim()) e.phone = 'Vui lòng nhập số điện thoại';
  else if (!PHONE_RE.test(a.phone.replace(/\s/g, ''))) e.phone = 'Số điện thoại không hợp lệ';
  if (!a.province) e.province = 'Vui lòng chọn tỉnh/thành phố';
  if (!a.address.trim()) e.address = 'Vui lòng nhập địa chỉ giao hàng';
  else if (a.address.trim().length < 8) e.address = 'Địa chỉ quá ngắn, vui lòng ghi rõ số nhà, đường, phường/xã';
  if (a.note.length > 250) e.note = 'Ghi chú tối đa 250 ký tự';
  return e;
}

export const orderService = {
  checkout({ shippingAddress, expectedItems, idempotencyKey }) {
    return apiRequest('/orders', { method: 'POST', auth: true, timeoutMs: 30000, headers: { 'Idempotency-Key': idempotencyKey }, body: { shippingAddress, expectedItems } });
  },
  listMine(query = {}, signal) {
    return apiRequest(apiQuery('/orders/me', { page: 1, size: 5, ...query }), { auth: true, signal });
  },
  async getMine(id, signal) {
    const { reviews, ...order } = await apiRequest('/orders/me/' + encodeURIComponent(id), { auth: true, signal });
    return { order, reviews: reviews ?? {} };
  },
  cancelMine(id, reason) {
    return apiRequest('/orders/me/' + encodeURIComponent(id) + '/cancel', { method: 'POST', auth: true, body: { reason } });
  },
};
