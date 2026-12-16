import { LOW_STOCK_THRESHOLD } from '@/constants';
import { normalize } from '@/utils/format';
import { commit, store } from './db';
import { ApiError, nowIso, paginate, request } from './http';
import { objectId } from './ids';
import { requireUser } from './session';
import { activeVariants, categoryName, isCategoryActive, isPublic, ratingSummary, soldMap, toCard, totalStock } from './catalog';
/** Size, colour and stock filters must be satisfied by the SAME active variant. */
function matchesVariant(p, q) {
  if (!q.sizes?.length && !q.colors?.length && !q.inStock) return true;
  return activeVariants(p).some(
    (v) =>
      (!q.sizes?.length || q.sizes.includes(v.size)) &&
      (!q.colors?.length || q.colors.includes(v.color)) &&
      (!q.inStock || v.stock > 0),
  );
}

function filterPublic(q) {
  const text = normalize(q.q ?? '');
  return store.db.products.filter(
    (p) =>
      isPublic(p) &&
      (!q.categoryId || p.categoryId === q.categoryId) &&
      (!q.categories?.length || q.categories.includes(p.categoryId)) &&
      (!q.brands?.length || q.brands.includes(p.brand)) &&
      (!q.genders?.length || q.genders.includes(p.gender)) &&
      (q.minPrice == null || p.price >= q.minPrice) &&
      (q.maxPrice == null || p.price <= q.maxPrice) &&
      (!text ||
        normalize(p.name).includes(text) ||
        normalize(p.brand).includes(text) ||
        normalize(categoryName(p.categoryId)).includes(text)) &&
      matchesVariant(p, q),
  );
}

function sortProducts(list, sort = 'newest') {
  return [...list].sort((a, b) => {
    if (sort === 'price-asc') return a.price - b.price;
    if (sort === 'price-desc') return b.price - a.price;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function validateProductPayload(data, id, checkGlobalSku = true) {
  const e = {};
  if (!data.name.trim()) e.name = 'Vui lòng nhập tên sản phẩm';
  else if (data.name.trim().length > 120) e.name = 'Tên sản phẩm tối đa 120 ký tự';
  if (!data.categoryId) e.categoryId = 'Vui lòng chọn danh mục';
  if (!data.brand.trim()) e.brand = 'Vui lòng nhập thương hiệu';
  if (!data.gender) e.gender = 'Vui lòng chọn giới tính';
  if (!Number.isFinite(data.price) || data.price <= 0) e.price = 'Giá bán phải lớn hơn 0';
  if (!data.description.trim()) e.description = 'Vui lòng nhập mô tả sản phẩm';
  if (!data.images.length) e.images = 'Vui lòng thêm ít nhất một hình ảnh';

  const otherSkus = checkGlobalSku
    ? new Set(store.db.products.filter((p) => p._id !== id).flatMap((p) => p.variants.map((v) => v.sku.toUpperCase())))
    : new Set();
  const seenSku = new Set();
  const seenCombo = new Set();
  data.variants.forEach((v, i) => {
    const sku = v.sku.trim().toUpperCase();
    if (!sku) e[`variants.${i}.sku`] = 'Nhập SKU';
    else if (seenSku.has(sku)) e[`variants.${i}.sku`] = 'SKU bị trùng';
    else if (otherSkus.has(sku)) e[`variants.${i}.sku`] = 'SKU đã dùng ở sản phẩm khác';
    seenSku.add(sku);
    if (!v.size) e[`variants.${i}.size`] = 'Chọn size';
    if (!v.color.trim()) e[`variants.${i}.color`] = 'Nhập màu';
    if (v.size && v.color.trim()) {
      const combo = `${v.size}-${normalize(v.color)}`;
      if (seenCombo.has(combo)) e[`variants.${i}.color`] = 'Trùng size và màu';
      seenCombo.add(combo);
    }
    if (!Number.isInteger(v.stock) || v.stock < 0) e[`variants.${i}.stock`] = 'Số nguyên ≥ 0';
  });
  if (!data.variants.length) e.variants = 'Vui lòng thêm ít nhất một biến thể';
  else if (data.status === 'ACTIVE' && !data.variants.some((v) => v.status === 'ACTIVE')) {
    e.variants = 'Sản phẩm đang bán cần ít nhất một biến thể hoạt động';
  }
  return e;
}
const availabilityOf = (stock) =>
  stock <= 0 ? 'out' : stock <= LOW_STOCK_THRESHOLD ? 'low' : 'in';

export const productService = {
  /** GET /api/products */
  list(q) {
    return request(() => {
      const sold = soldMap();
      const cards = filterPublic(q).map((p) => toCard(p, sold));
      return paginate(sortProducts(cards, q.sort), q.page, q.size ?? 9);
    }, 320);
  },

  /** GET /api/products/facets — values available for filters. */
  facets(categoryId) {
    return request(() => {
      const list = store.db.products.filter((p) => isPublic(p) && (!categoryId || p.categoryId === categoryId));
      const brandCount = new Map();
      list.forEach((p) => brandCount.set(p.brand, (brandCount.get(p.brand) ?? 0) + 1));
      const variants = list.flatMap(activeVariants);
      return {
        brands: [...brandCount.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)),
        sizes: [...new Set(variants.map((v) => v.size))].sort((a, b) => a - b),
        colors: [...new Set(variants.map((v) => v.color))].sort((a, b) => a.localeCompare(b)),
        genders: ['MALE', 'FEMALE', 'UNISEX'].filter((g) => list.some((p) => p.gender === g)),
      };
    }, 160);
  },

  /** GET /api/products/{id} */
  detail(id) {
    return request(() => {
      const p = store.db.products.find((x) => x._id === id);
      if (!p || p.status === 'DELETED') throw new ApiError('NOT_FOUND', 'Sản phẩm không tồn tại.');
      if (p.status !== 'ACTIVE' || !isCategoryActive(p.categoryId)) {
        throw new ApiError('PRODUCT_UNAVAILABLE', 'Sản phẩm này hiện đã ngừng kinh doanh.');
      }
      const category = store.db.categories.find((c) => c._id === p.categoryId);
      return { product: p, category, rating: ratingSummary(p._id), sold: soldMap().get(p._id) ?? 0 };
    });
  },

  related(id, limit = 4) {
    return request(() => {
      const p = store.db.products.find((x) => x._id === id);
      if (!p) return [];
      const sold = soldMap();
      const pool = store.db.products.filter((x) => x._id !== id && isPublic(x));
      const same = pool.filter((x) => x.categoryId === p.categoryId);
      const rest = pool.filter((x) => x.categoryId !== p.categoryId && x.gender === p.gender);
      return [...same, ...rest].slice(0, limit).map((x) => toCard(x, sold));
    }, 200);
  },

  /** GET /api/home */
  home() {
    return request(() => {
      const sold = soldMap();
      const cards = store.db.products.filter(isPublic).map((p) => toCard(p, sold));
      const featured = [...cards]
        .filter((c) => c.reviewCount > 0 && c.inStock)
        .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
        .slice(0, 4);
      const newArrivals = sortProducts(cards, 'newest').slice(0, 4);
      const bestSellers = [...cards].sort((a, b) => b.sold - a.sold).slice(0, 4);
      return { featured, newArrivals, bestSellers };
    }, 300);
  },

  // ---------- Admin ----------

  /** GET /api/admin/products */
  adminList(q) {
    return request(() => {
      requireUser('ADMIN');
      const text = normalize(q.q ?? '');
      const live = store.db.products.filter((p) => p.status !== 'DELETED');
      const summary = {
        total: live.length,
        active: live.filter((p) => p.status === 'ACTIVE').length,
        inactive: live.filter((p) => p.status === 'INACTIVE').length,
        lowStock: live.filter((p) => activeVariants(p).some((v) => v.stock > 0 && v.stock <= LOW_STOCK_THRESHOLD)).length,
        outOfStock: live.filter((p) => totalStock(p) === 0).length,
        deleted: store.db.products.length - live.length,
      };
      const ordered = new Set(store.db.orders.flatMap((o) => o.items.map((i) => i.productId)));
      const rows = store.db.products
        .filter(
          (p) =>
            (q.status ? p.status === q.status : p.status !== 'DELETED') &&
            (!q.categoryId || p.categoryId === q.categoryId) &&
            (!q.brand || p.brand === q.brand) &&
            (!text || normalize(p.name).includes(text) || p.variants.some((v) => normalize(v.sku).includes(text))),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((p) => ({
          _id: p._id,
          name: p.name,
          image: p.images[0] ?? '',
          brand: p.brand,
          categoryId: p.categoryId,
          categoryName: categoryName(p.categoryId),
          price: p.price,
          variantCount: p.variants.length,
          totalStock: totalStock(p),
          lowStock: activeVariants(p).some((v) => v.stock > 0 && v.stock <= LOW_STOCK_THRESHOLD),
          status: p.status,
          hasOrders: ordered.has(p._id),
        }));
      return { page: paginate(rows, q.page, q.size ?? 8), summary };
    });
  },

  adminGet(id) {
    return request(() => {
      requireUser('ADMIN');
      const p = store.db.products.find((x) => x._id === id);
      if (!p) throw new ApiError('NOT_FOUND', 'Không tìm thấy sản phẩm.');
      return { product: p, categoryName: categoryName(p.categoryId), rating: ratingSummary(p._id), sold: soldMap().get(p._id) ?? 0 };
    }, 200);
  },

  brands() {
    return request(() => [...new Set(store.db.products.map((p) => p.brand))].sort((a, b) => a.localeCompare(b)), 120);
  },

  /** POST /api/admin/products  |  PUT /api/admin/products/{id} */
  save(payload, id) {
    return request(() => {
      requireUser('ADMIN');
      const errors = validateProductPayload(payload, id);
      if (Object.keys(errors).length) throw new ApiError('VALIDATION_ERROR', 'Vui lòng kiểm tra lại các trường được đánh dấu.', errors);
      const variants = payload.variants.map((v) => ({ ...v, sku: v.sku.trim().toUpperCase(), color: v.color.trim() }));
      const clean = { ...payload, name: payload.name.trim(), brand: payload.brand.trim(), description: payload.description.trim(), variants };
      const now = nowIso();
      if (id) {
        const p = store.db.products.find((x) => x._id === id);
        if (!p) throw new ApiError('NOT_FOUND', 'Không tìm thấy sản phẩm.');
        Object.assign(p, clean, { updatedAt: now });
        commit();
        return p;
      }
      const doc = { _id: objectId(), ...clean, createdAt: now, updatedAt: now };
      store.db.products.push(doc);
      commit();
      return doc;
    }, 500);
  },

  setStatus(id, status) {
    return request(() => {
      requireUser('ADMIN');
      const p = store.db.products.find((x) => x._id === id);
      if (!p) throw new ApiError('NOT_FOUND', 'Không tìm thấy sản phẩm.');
      if (status === 'ACTIVE' && !activeVariants(p).length) {
        throw new ApiError('NO_ACTIVE_VARIANT', 'Sản phẩm cần ít nhất một biến thể hoạt động để mở bán.');
      }
      p.status = status;
      p.updatedAt = nowIso();
      commit();
      return p;
    });
  },

  /** Soft delete keeps the document so historical orders stay intact. */
  softDelete(id) {
    return request(() => {
      requireUser('ADMIN');
      const p = store.db.products.find((x) => x._id === id);
      if (!p) throw new ApiError('NOT_FOUND', 'Không tìm thấy sản phẩm.');
      p.status = 'DELETED';
      p.updatedAt = nowIso();
      commit();
      return p;
    });
  },

  restore(id) {
    return request(() => {
      requireUser('ADMIN');
      const p = store.db.products.find((x) => x._id === id);
      if (!p) throw new ApiError('NOT_FOUND', 'Không tìm thấy sản phẩm.');
      p.status = 'INACTIVE';
      p.updatedAt = nowIso();
      commit();
      return p;
    });
  },

  /** GET /api/admin/inventory — variant-level rows. */
  inventory(q) {
    return request(() => {
      requireUser('ADMIN');
      const text = normalize(q.q ?? '');
      const all = store.db.products
        .filter((p) => p.status !== 'DELETED')
        .flatMap((p) =>
          p.variants.map((v) => ({
            productId: p._id,
            productName: p.name,
            productStatus: p.status,
            image: p.images[0] ?? '',
            categoryName: categoryName(p.categoryId),
            sku: v.sku,
            size: v.size,
            color: v.color,
            stock: v.stock,
            status: v.status,
            availability: availabilityOf(v.stock),
          })),
        );
      const scoped = all.filter(
        (r) =>
          (!q.productId || r.productId === q.productId) &&
          (!q.categoryId || store.db.products.find((p) => p._id === r.productId)?.categoryId === q.categoryId) &&
          (!text || normalize(r.productName).includes(text) || normalize(r.sku).includes(text)),
      );
      const test = (r, f) =>
        f === 'all' ||
        (f === 'inactive' ? r.status === 'INACTIVE' : r.status === 'ACTIVE' && (f === 'in' ? r.stock > 0 : r.availability === f));
      const counts = {
        all: scoped.length,
        in: scoped.filter((r) => test(r, 'in')).length,
        low: scoped.filter((r) => test(r, 'low')).length,
        out: scoped.filter((r) => test(r, 'out')).length,
        inactive: scoped.filter((r) => test(r, 'inactive')).length,
      };
      const rows = scoped.filter((r) => test(r, q.filter ?? 'all')).sort((a, b) => a.stock - b.stock || a.productName.localeCompare(b.productName));
      return { page: paginate(rows, q.page, q.size ?? 10), counts, totalUnits: scoped.reduce((s, r) => s + (r.status === 'ACTIVE' ? r.stock : 0), 0) };
    });
  },

  /** PATCH /api/admin/products/{id}/variants/{sku} */
  updateVariant(productId, sku, data) {
    return request(() => {
      requireUser('ADMIN');
      if (!Number.isInteger(data.stock) || data.stock < 0) {
        throw new ApiError('VALIDATION_ERROR', 'Tồn kho phải là số nguyên không âm.', { stock: 'Tồn kho phải là số nguyên không âm' });
      }
      const p = store.db.products.find((x) => x._id === productId);
      const v = p?.variants.find((x) => x.sku === sku);
      if (!p || !v) throw new ApiError('NOT_FOUND', 'Không tìm thấy biến thể.');
      v.stock = data.stock;
      v.status = data.status;
      p.updatedAt = nowIso();
      commit();
      return v;
    });
  },
};
