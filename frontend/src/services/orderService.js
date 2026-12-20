import { adminList, adminRequest } from './adminApi';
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
  checkout({ shippingAddress, expectedItems, idempotencyKey, paymentMethod = 'COD' }) {
    return apiRequest('/orders', { method: 'POST', auth: true, timeoutMs: 30000, headers: { 'Idempotency-Key': idempotencyKey }, body: { shippingAddress, expectedItems, paymentMethod } });
  },
  listMine(query = {}, signal) {
    return apiRequest(apiQuery('/orders/me', { page: 1, size: 5, ...query }), { auth: true, signal });
  },
  async getMine(id, signal) {
    const { reviews, ...order } = await apiRequest('/orders/me/' + encodeURIComponent(id), { auth: true, signal });
    return { order, reviews: reviews ?? {} };
  },
  confirmReceived(id) {
    return apiRequest('/orders/me/' + encodeURIComponent(id) + '/confirm-received', { method: 'POST', auth: true });
  },
  cancelMine(id, reason) {
    return apiRequest('/orders/me/' + encodeURIComponent(id) + '/cancel', { method: 'POST', auth: true, body: { reason } });
  },
  async adminList(query, signal) {
    const result = await adminList('/orders', { size: 8, ...query }, signal);
    return { ...result, page: { ...result.page, content: result.page.content.map((o) => ({
      ...o, customerName: o.customer?.fullName, customerEmail: o.customer?.email,
      itemCount: o.items.reduce((sum, item) => sum + item.quantity, 0),
    })) } };
  },
  async adminGet(id, signal) {
    const { customer, ...order } = await adminRequest('/orders/' + encodeURIComponent(id), { signal });
    return { order, customer };
  },
  updateStatus(id, status, reason) {
    return adminRequest('/orders/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: { status, reason } });
  },
};
