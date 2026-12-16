import { LOW_STOCK_THRESHOLD } from '@/constants';
import { store } from './db';
export const activeVariants = (p) => p.variants.filter((v) => v.status === 'ACTIVE');
export const totalStock = (p) => activeVariants(p).reduce((s, v) => s + v.stock, 0);

export function categoryName(id) {
  return store.db.categories.find((c) => c._id === id)?.name ?? 'Không xác định';
}

export function isCategoryActive(id) {
  return store.db.categories.find((c) => c._id === id)?.status === 'ACTIVE';
}

/** Visible on the storefront: product ACTIVE and its category ACTIVE. */
export function isPublic(p) {
  return p.status === 'ACTIVE' && isCategoryActive(p.categoryId);
}

export function ratingSummary(productId) {
  const visible = store.db.reviews.filter((r) => r.productId === productId && r.status === 'VISIBLE');
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  visible.forEach((r) => {
    distribution[r.rating]++;
  });
  const average = visible.length ? visible.reduce((s, r) => s + r.rating, 0) / visible.length : 0;
  return { average: Math.round(average * 10) / 10, count: visible.length, distribution };
}

/** Quantity sold per product, from COMPLETED orders only. */
export function soldMap(from, to) {
  const map = new Map();
  store.db.orders.forEach((o) => {
    if (o.status !== 'COMPLETED' || !o.completedAt) return;
    const t = new Date(o.completedAt).getTime();
    if ((from && t < from) || (to && t > to)) return;
    o.items.forEach((it) => map.set(it.productId, (map.get(it.productId) ?? 0) + it.quantity));
  });
  return map;
}

export function toCard(p, sold = soldMap()) {
  const rating = ratingSummary(p._id);
  const stock = totalStock(p);
  return {
    _id: p._id,
    name: p.name,
    brand: p.brand,
    price: p.price,
    image: p.images[0] ?? '',
    categoryId: p.categoryId,
    categoryName: categoryName(p.categoryId),
    gender: p.gender,
    rating: rating.average,
    reviewCount: rating.count,
    totalStock: stock,
    inStock: stock > 0,
    lowStock: stock > 0 && stock <= LOW_STOCK_THRESHOLD * 2,
    colors: [...new Set(activeVariants(p).map((v) => v.color))],
    createdAt: p.createdAt,
    sold: sold.get(p._id) ?? 0,
  };
}
