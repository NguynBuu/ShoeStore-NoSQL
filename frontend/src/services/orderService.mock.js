import { ORDER_TRANSITIONS, SHIPPING_FEE } from '@/constants';
import { normalize } from '@/utils/format';
import { PHONE_RE } from '@/utils/validation';
import { commit, store } from './db';
import { ApiError, inDateRange, nowIso, paginate, request } from './http';
import { objectId } from './ids';
import { requireUser, toPublicUser } from './session';
import { evaluateLine } from './cartService.mock';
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

/** Return purchased quantities to inventory. Only called on the transition into CANCELLED. */
function restoreInventory(order) {
  order.items.forEach((it) => {
    const v = store.db.products.find((p) => p._id === it.productId)?.variants.find((x) => x.sku === it.sku);
    if (v) v.stock += it.quantity;
  });
}

function transition(order, next, reason) {
  if (!ORDER_TRANSITIONS[order.status].includes(next)) {
    throw new ApiError('INVALID_TRANSITION', 'Không thể chuyển đơn hàng sang trạng thái này.');
  }
  const now = nowIso();
  if (next === 'CANCELLED') {
    if (!reason?.trim()) throw new ApiError('VALIDATION_ERROR', 'Vui lòng nhập lý do hủy đơn.', { reason: 'Vui lòng nhập lý do hủy đơn' });
    restoreInventory(order);
    order.cancelReason = reason.trim();
    order.cancelledAt = now;
  }
  if (next === 'COMPLETED') order.completedAt = now;
  order.status = next;
  order.updatedAt = now;
}

function reviewStateFor(order) {
  const result = {};
  order.items.forEach((it) => {
    const r = store.db.reviews.find(
      (x) => x.userId === order.userId && x.productId === it.productId && x.orderId === order._id && x.status !== 'DELETED',
    );
    result[it.productId] = r ? { reviewId: r._id, rating: r.rating, status: r.status } : null;
  });
  return result;
}

function nextOrderCode(date) {
  const yy = String(date.getFullYear()).slice(2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  let seq = store.db.orders.length + 1;
  let code = `SS${yy}${mm}${dd}${String(seq).padStart(3, '0')}`;
  while (store.db.orders.some((o) => o.orderCode === code)) code = `SS${yy}${mm}${dd}${String(++seq).padStart(3, '0')}`;
  return code;
}

export const orderService = {
  /** POST /api/orders — rechecks price, availability and stock, then decrements inventory. */
  checkout(payload) {
    return request(() => {
      const user = requireUser('CUSTOMER');
      const prior = store.client.checkoutKeys[payload.idempotencyKey];
      if (prior) {
        const existing = store.db.orders.find((o) => o._id === prior);
        if (existing) return existing;
      }
      const fieldErrors = validateAddress(payload.shippingAddress);
      if (Object.keys(fieldErrors).length) throw new ApiError('VALIDATION_ERROR', 'Vui lòng kiểm tra thông tin giao hàng.', fieldErrors);

      const cart = store.db.carts.find((c) => c.userId === user._id);
      if (!cart || !cart.items.length) throw new ApiError('CART_EMPTY', 'Giỏ hàng của bạn đang trống.');
      const sig = (arr) => arr.map((i) => `${i.sku}:${i.quantity}`).sort().join('|');
      if (sig(cart.items) !== sig(payload.expectedItems)) {
        throw new ApiError('CART_CHANGED', 'Giỏ hàng vừa thay đổi. Vui lòng kiểm tra lại đơn hàng trước khi đặt.');
      }
      const lines = cart.items.map((i) => evaluateLine(i, user._id));
      const bad = lines.find((l) => l.issue);
      if (bad) throw new ApiError('CART_INVALID', `${bad.name}: ${bad.issue.message}. Vui lòng cập nhật giỏ hàng.`);
      const changed = lines.filter((l) => payload.expectedItems.find((e) => e.sku === l.sku)?.unitPrice !== l.price);
      if (changed.length) {
        throw new ApiError(
          'PRICE_CHANGED',
          `Giá của ${changed.map((c) => c.name).join(', ')} vừa được cập nhật. Vui lòng xem lại tổng tiền trước khi xác nhận.`,
        );
      }

      const now = new Date();
      const items = lines.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        productName: l.name,
        image: l.image,
        size: l.size,
        color: l.color,
        unitPrice: l.price,
        quantity: l.quantity,
        totalPrice: l.price * l.quantity,
      }));
      items.forEach((it) => {
        const v = store.db.products.find((p) => p._id === it.productId).variants.find((x) => x.sku === it.sku);
        v.stock -= it.quantity;
      });
      const subtotal = items.reduce((s, i) => s + i.totalPrice, 0);
      const a = payload.shippingAddress;
      const order = {
        _id: objectId(now),
        orderCode: nextOrderCode(now),
        userId: user._id,
        items,
        shippingAddress: {
          recipientName: a.recipientName.trim(),
          phone: a.phone.replace(/\s/g, ''),
          address: a.address.trim(),
          province: a.province,
          note: a.note.trim(),
        },
        subtotal,
        shippingFee: SHIPPING_FEE,
        totalAmount: subtotal + SHIPPING_FEE,
        paymentMethod: 'COD',
        status: 'PENDING',
        cancelReason: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        completedAt: null,
        cancelledAt: null,
      };
      store.db.orders.push(order);
      cart.items = [];
      cart.updatedAt = now.toISOString();
      store.client.cartPrices[user._id] = {};
      store.client.checkoutKeys[payload.idempotencyKey] = order._id;
      commit();
      return order;
    }, 900);
  },

  /** GET /api/orders/me */
  listMine(q) {
    return request(() => {
      const user = requireUser('CUSTOMER');
      const text = normalize(q.q ?? '');
      const mine = store.db.orders.filter((o) => o.userId === user._id);
      const counts = Object.fromEntries(
        ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED'].map((s) => [s, mine.filter((o) => o.status === s).length]),
      );
      const rows = mine
        .filter((o) => (!q.status || o.status === q.status) && (!text || normalize(o.orderCode).includes(text)))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((o) => {
          const state = reviewStateFor(o);
          return { ...o, pendingReviews: o.status === 'COMPLETED' ? Object.values(state).filter((x) => !x).length : 0 };
        });
      return { page: paginate(rows, q.page, q.size ?? 5), counts, total: mine.length };
    });
  },

  /** GET /api/orders/me/{id} */
  getMine(id) {
    return request(() => {
      const user = requireUser('CUSTOMER');
      const order = store.db.orders.find((o) => o._id === id && o.userId === user._id);
      if (!order) throw new ApiError('NOT_FOUND', 'Không tìm thấy đơn hàng.');
      return { order, reviews: reviewStateFor(order) };
    });
  },

  /** POST /api/orders/me/{id}/cancel — customers may only cancel their own PENDING orders. */
  cancelMine(id, reason) {
    return request(() => {
      const user = requireUser('CUSTOMER');
      const order = store.db.orders.find((o) => o._id === id && o.userId === user._id);
      if (!order) throw new ApiError('NOT_FOUND', 'Không tìm thấy đơn hàng.');
      if (order.status !== 'PENDING') throw new ApiError('INVALID_TRANSITION', 'Chỉ có thể hủy đơn hàng đang chờ xác nhận.');
      transition(order, 'CANCELLED', reason);
      commit();
      return order;
    }, 450);
  },

  /** GET /api/admin/orders */
  adminList(q) {
    return request(() => {
      requireUser('ADMIN');
      const text = normalize(q.q ?? '');
      const users = new Map(store.db.users.map((u) => [u._id, u]));
      const scoped = store.db.orders.filter((o) => (!q.from && !q.to) || inDateRange(o.createdAt, q.from, q.to));
      const counts = Object.fromEntries(
        ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED'].map((s) => [s, scoped.filter((o) => o.status === s).length]),
      );
      const rows = scoped
        .map((o) => ({
          ...o,
          customerName: users.get(o.userId)?.fullName ?? 'Khách hàng',
          customerEmail: users.get(o.userId)?.email ?? '',
          itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
        }))
        .filter(
          (o) =>
            (!q.status || o.status === q.status) &&
            (!text || normalize(o.orderCode).includes(text) || normalize(o.customerName).includes(text) || normalize(o.shippingAddress.recipientName).includes(text)),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { page: paginate(rows, q.page, q.size ?? 8), counts, total: scoped.length };
    });
  },

  /** GET /api/admin/orders/{id} */
  adminGet(id) {
    return request(() => {
      requireUser('ADMIN');
      const order = store.db.orders.find((o) => o._id === id);
      if (!order) throw new ApiError('NOT_FOUND', 'Không tìm thấy đơn hàng.');
      const user = store.db.users.find((u) => u._id === order.userId);
      const customerOrders = store.db.orders.filter((o) => o.userId === order.userId).length;
      return { order, customer: user ? toPublicUser(user) : null, customerOrders };
    });
  },

  /** PATCH /api/admin/orders/{id}/status — forward-only state machine. */
  updateStatus(id, next, reason) {
    return request(() => {
      requireUser('ADMIN');
      const order = store.db.orders.find((o) => o._id === id);
      if (!order) throw new ApiError('NOT_FOUND', 'Không tìm thấy đơn hàng.');
      transition(order, next, reason);
      commit();
      return order;
    }, 420);
  },
};
