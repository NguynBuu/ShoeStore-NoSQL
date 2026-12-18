import { REVIEW_MAX_LENGTH } from '@/constants';
import { commit, store } from './db';
import { ApiError, inDateRange, nowIso, paginate, request } from './http';
import { objectId } from './ids';
import { requireUser, sessionUser } from './session';
import { ratingSummary } from './catalog';
function validate(rating, comment) {
  const e = {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) e.rating = 'Vui lòng chọn số sao từ 1 đến 5';
  if (!comment.trim()) e.comment = 'Vui lòng nhập nội dung đánh giá';
  else if (comment.trim().length < 10) e.comment = 'Nội dung đánh giá tối thiểu 10 ký tự';
  else if (comment.length > REVIEW_MAX_LENGTH) e.comment = `Nội dung tối đa ${REVIEW_MAX_LENGTH} ký tự`;
  if (Object.keys(e).length) throw new ApiError('VALIDATION_ERROR', 'Đánh giá chưa hợp lệ.', e);
}

/** Completed orders of the user that contain the product and have no active review yet. */
function eligibleOrders(userId, productId) {
  return store.db.orders
    .filter((o) => o.userId === userId && o.status === 'COMPLETED' && o.items.some((i) => i.productId === productId))
    .filter(
      (o) => !store.db.reviews.some((r) => r.userId === userId && r.productId === productId && r.orderId === o._id && r.status !== 'DELETED'),
    )
    .map((o) => ({ orderId: o._id, orderCode: o.orderCode, completedAt: o.completedAt }));
}

export const reviewService = {
  /** GET /api/products/{id}/reviews — VISIBLE reviews only. */
  productReviews(productId, q) {
    return request(() => {
      const me = sessionUser();
      const users = new Map(store.db.users.map((u) => [u._id, u.fullName]));
      const rows = store.db.reviews
        .filter((r) => r.productId === productId && r.status === 'VISIBLE' && (!q.rating || r.rating === q.rating))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => ({
          _id: r._id,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          userName: users.get(r.userId) ?? 'Khách hàng',
          isMine: me?._id === r.userId,
          verified: true,
        }));
      return { summary: ratingSummary(productId), page: paginate(rows, q.page, q.size ?? 4) };
    }, 220);
  },

  /** GET /api/products/{id}/reviews/me — review eligibility and own reviews (any status except DELETED). */
  myContext(productId) {
    return request(() => {
      const me = sessionUser();
      if (!me || me.role !== 'CUSTOMER') return { eligible: [], mine: [], hasPurchased: false };
      const orders = new Map(store.db.orders.map((o) => [o._id, o.orderCode]));
      const mine = store.db.reviews
        .filter((r) => r.userId === me._id && r.productId === productId && r.status !== 'DELETED')
        .map((r) => ({ ...r, orderCode: orders.get(r.orderId) ?? '' }));
      const hasPurchased = store.db.orders.some((o) => o.userId === me._id && o.items.some((i) => i.productId === productId));
      return { eligible: eligibleOrders(me._id, productId), mine, hasPurchased };
    }, 200);
  },

  /** POST /api/reviews — one review per (customer, product, order) for COMPLETED orders. */
  create(data) {
    return request(() => {
      const me = requireUser('CUSTOMER');
      validate(data.rating, data.comment);
      const order = store.db.orders.find((o) => o._id === data.orderId && o.userId === me._id);
      if (!order || order.status !== 'COMPLETED' || !order.items.some((i) => i.productId === data.productId)) {
        throw new ApiError('NOT_ELIGIBLE', 'Bạn chỉ có thể đánh giá sản phẩm đã mua trong đơn hàng hoàn thành.');
      }
      const existing = store.db.reviews.find((r) => r.userId === me._id && r.productId === data.productId && r.orderId === data.orderId);
      const now = nowIso();
      if (existing && existing.status !== 'DELETED') throw new ApiError('DUPLICATE_REVIEW', 'Bạn đã đánh giá sản phẩm này cho đơn hàng này.');
      if (existing) {
        // Re-review after the customer deleted their own review: reuse the unique (user, product, order) document.
        Object.assign(existing, { rating: data.rating, comment: data.comment.trim(), status: 'VISIBLE', createdAt: now, updatedAt: now });
        commit();
        return existing;
      }
      const doc = {
        _id: objectId(),
        userId: me._id,
        productId: data.productId,
        orderId: data.orderId,
        rating: data.rating,
        comment: data.comment.trim(),
        status: 'VISIBLE',
        createdAt: now,
        updatedAt: now,
      };
      store.db.reviews.push(doc);
      commit();
      return doc;
    }, 450);
  },

  /** PUT /api/reviews/{id} — owner only. Moderation status is preserved. */
  update(id, data) {
    return request(() => {
      const me = requireUser('CUSTOMER');
      validate(data.rating, data.comment);
      const r = store.db.reviews.find((x) => x._id === id && x.userId === me._id && x.status !== 'DELETED');
      if (!r) throw new ApiError('NOT_FOUND', 'Không tìm thấy đánh giá.');
      r.rating = data.rating;
      r.comment = data.comment.trim();
      r.updatedAt = nowIso();
      commit();
      return r;
    }, 400);
  },

  /** DELETE /api/reviews/{id} — soft delete by owner. */
  remove(id) {
    return request(() => {
      const me = requireUser('CUSTOMER');
      const r = store.db.reviews.find((x) => x._id === id && x.userId === me._id && x.status !== 'DELETED');
      if (!r) throw new ApiError('NOT_FOUND', 'Không tìm thấy đánh giá.');
      r.status = 'DELETED';
      r.updatedAt = nowIso();
      commit();
      return true;
    }, 350);
  },

  /** GET /api/admin/reviews */
  adminList(q) {
    return request(() => {
      requireUser('ADMIN');
      const users = new Map(store.db.users.map((u) => [u._id, u]));
      const products = new Map(store.db.products.map((p) => [p._id, p]));
      const orders = new Map(store.db.orders.map((o) => [o._id, o.orderCode]));
      const all = store.db.reviews;
      const visible = all.filter((r) => r.status === 'VISIBLE');
      const summary = {
        total: all.length,
        visible: visible.length,
        hidden: all.filter((r) => r.status === 'HIDDEN').length,
        deleted: all.filter((r) => r.status === 'DELETED').length,
        average: visible.length ? Math.round((visible.reduce((s, r) => s + r.rating, 0) / visible.length) * 10) / 10 : 0,
      };
      const rows = all
        .filter(
          (r) =>
            (!q.productId || r.productId === q.productId) &&
            (!q.rating || r.rating === q.rating) &&
            (!q.status || r.status === q.status) &&
            ((!q.from && !q.to) || inDateRange(r.createdAt, q.from, q.to)),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => ({
          ...r,
          productName: products.get(r.productId)?.name ?? 'Sản phẩm đã xóa',
          productImage: products.get(r.productId)?.images[0] ?? '',
          customerName: users.get(r.userId)?.fullName ?? 'Khách hàng',
          customerEmail: users.get(r.userId)?.email ?? '',
          orderCode: orders.get(r.orderId) ?? '',
        }));
      const reviewedProducts = [...new Set(all.map((r) => r.productId))]
        .map((id) => ({ id, name: products.get(id)?.name ?? 'Sản phẩm đã xóa' }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return { page: paginate(rows, q.page, q.size ?? 8), summary, products: reviewedProducts };
    });
  },

  /** PATCH /api/admin/reviews/{id}/status — admins moderate visibility only, never content. */
  setStatus(id, status) {
    return request(() => {
      requireUser('ADMIN');
      const r = store.db.reviews.find((x) => x._id === id);
      if (!r) throw new ApiError('NOT_FOUND', 'Không tìm thấy đánh giá.');
      if (r.status === 'DELETED') throw new ApiError('INVALID_STATE', 'Đánh giá đã bị khách hàng xóa.');
      r.status = status;
      r.updatedAt = nowIso();
      commit();
      return r;
    });
  },
};
