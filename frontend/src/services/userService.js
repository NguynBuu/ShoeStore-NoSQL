import { normalize } from '@/utils/format';
import { commit, store } from './db';
import { ApiError, nowIso, paginate, request } from './http';
import { requireUser, toPublicUser } from './session';

export const userService = {
  /** GET /api/admin/users — customers only, never includes password hashes. */
  list(q) {
    return request(() => {
      requireUser('ADMIN');
      const text = normalize(q.q ?? '');
      const customers = store.db.users.filter((u) => u.role === 'CUSTOMER');
      const summary = {
        total: customers.length,
        active: customers.filter((u) => u.status === 'ACTIVE').length,
        locked: customers.filter((u) => u.status === 'LOCKED').length,
      };
      const rows = customers
        .filter(
          (u) =>
            (!q.status || u.status === q.status) &&
            (!text || normalize(u.fullName).includes(text) || u.email.toLowerCase().includes(text) || u.phone.includes(text)),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((u) => {
          const orders = store.db.orders.filter((o) => o.userId === u._id);
          return {
            ...toPublicUser(u),
            orderCount: orders.length,
            totalSpent: orders.filter((o) => o.status === 'COMPLETED').reduce((s, o) => s + o.totalAmount, 0),
          };
        });
      return { page: paginate(rows, q.page, q.size ?? 8), summary };
    });
  },

  /** GET /api/admin/users/{id} */
  get(id) {
    return request(() => {
      requireUser('ADMIN');
      const u = store.db.users.find((x) => x._id === id && x.role === 'CUSTOMER');
      if (!u) throw new ApiError('NOT_FOUND', 'Không tìm thấy khách hàng.');
      const orders = store.db.orders.filter((o) => o.userId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return {
        user: toPublicUser(u),
        orders: orders.map((o) => ({ _id: o._id, orderCode: o.orderCode, createdAt: o.createdAt, totalAmount: o.totalAmount, status: o.status })),
        stats: {
          orderCount: orders.length,
          completed: orders.filter((o) => o.status === 'COMPLETED').length,
          totalSpent: orders.filter((o) => o.status === 'COMPLETED').reduce((s, o) => s + o.totalAmount, 0),
          reviews: store.db.reviews.filter((r) => r.userId === id && r.status !== 'DELETED').length,
        },
      };
    }, 220);
  },

  /** PATCH /api/admin/users/{id}/status */
  setStatus(id, status) {
    return request(() => {
      requireUser('ADMIN');
      const u = store.db.users.find((x) => x._id === id && x.role === 'CUSTOMER');
      if (!u) throw new ApiError('NOT_FOUND', 'Không tìm thấy khách hàng.');
      u.status = status;
      u.updatedAt = nowIso();
      commit();
      return toPublicUser(u);
    });
  },
};
