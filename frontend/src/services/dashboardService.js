import { LOW_STOCK_THRESHOLD } from '@/constants';
import { store } from './db';
import { inDateRange, request } from './http';
import { requireUser } from './session';
import { soldMap } from './catalog';
/** All metrics are derived from the same mock collections used by the storefront. */
export const dashboardService = {
  stats(range) {
    return request(() => {
      requireUser('ADMIN');
      const { from, to } = range;
      const inRange = (iso) => (!from && !to ? !!iso : inDateRange(iso, from, to));
      const orders = store.db.orders;
      const completed = orders.filter((o) => o.status === 'COMPLETED' && inRange(o.completedAt));
      const created = orders.filter((o) => inRange(o.createdAt));
      const revenue = completed.reduce((s, o) => s + o.totalAmount, 0);
      const customers = store.db.users.filter((u) => u.role === 'CUSTOMER');
      const liveProducts = store.db.products.filter((p) => p.status !== 'DELETED');

      // Monthly revenue by completedAt (max 12 buckets ending at `to` or now)
      const end = to ? new Date(`${to}T00:00:00`) : new Date();
      const firstCompleted = orders.filter((o) => o.completedAt).map((o) => new Date(o.completedAt).getTime());
      const start = from ? new Date(`${from}T00:00:00`) : new Date(Math.min(...firstCompleted, end.getTime()));
      const months = [];
      const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
      const last = new Date(end.getFullYear(), end.getMonth(), 1);
      while (cursor <= last) {
        const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
        months.push({ key, label: `T${cursor.getMonth() + 1}/${String(cursor.getFullYear()).slice(2)}`, revenue: 0, orders: 0 });
        cursor.setMonth(cursor.getMonth() + 1);
      }
      const monthly = months.slice(-12);
      completed.forEach((o) => {
        const d = new Date(o.completedAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const m = monthly.find((x) => x.key === key);
        if (m) {
          m.revenue += o.totalAmount;
          m.orders += 1;
        }
      });

      const statuses = ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED'];
      const byStatus = statuses.map((status) => ({ status, count: created.filter((o) => o.status === status).length }));

      const fromT = from ? new Date(`${from}T00:00:00`).getTime() : undefined;
      const toT = to ? new Date(`${to}T23:59:59.999`).getTime() : undefined;
      const sold = soldMap(fromT, toT);
      const revenueBy = new Map();
      completed.forEach((o) => o.items.forEach((i) => revenueBy.set(i.productId, (revenueBy.get(i.productId) ?? 0) + i.totalPrice)));
      const topProducts = [...sold.entries()]
        .sort((a, b) => b[1] - a[1] || (revenueBy.get(b[0]) ?? 0) - (revenueBy.get(a[0]) ?? 0))
        .slice(0, 5)
        .map(([productId, quantity]) => {
          const p = store.db.products.find((x) => x._id === productId);
          const fallback = orders.flatMap((o) => o.items).find((i) => i.productId === productId);
          return {
            productId,
            name: p?.name ?? fallback?.productName ?? 'Sản phẩm',
            image: p?.images[0] ?? fallback?.image ?? '',
            quantity,
            revenue: revenueBy.get(productId) ?? 0,
          };
        });

      const users = new Map(store.db.users.map((u) => [u._id, u.fullName]));
      const recentOrders = [...created]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6)
        .map((o) => ({
          _id: o._id,
          orderCode: o.orderCode,
          customerName: users.get(o.userId) ?? 'Khách hàng',
          createdAt: o.createdAt,
          totalAmount: o.totalAmount,
          status: o.status,
          itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
        }));

      const variantRows = liveProducts.flatMap((p) =>
        p.variants
          .filter((v) => v.status === 'ACTIVE')
          .map((v) => ({ productId: p._id, productName: p.name, image: p.images[0] ?? '', sku: v.sku, size: v.size, color: v.color, stock: v.stock, productActive: p.status === 'ACTIVE' })),
      );
      const lowStock = variantRows
        .filter((v) => v.stock > 0 && v.stock <= LOW_STOCK_THRESHOLD)
        .sort((a, b) => a.stock - b.stock)
        .map(({ productActive: _a, ...rest }) => rest);
      const outOfStock = variantRows.filter((v) => v.stock === 0 && v.productActive).map(({ productActive: _a, stock: _s, ...rest }) => rest);

      return {
        kpis: {
          revenue,
          completedOrders: completed.length,
          totalOrders: created.length,
          avgOrderValue: completed.length ? Math.round(revenue / completed.length) : 0,
          totalProducts: liveProducts.length,
          activeProducts: liveProducts.filter((p) => p.status === 'ACTIVE').length,
          totalCustomers: customers.length,
          newCustomers: customers.filter((u) => inRange(u.createdAt)).length,
        },
        monthly,
        byStatus,
        topProducts,
        recentOrders,
        lowStock,
        outOfStock,
      };
    }, 380);
  },
};
