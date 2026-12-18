import { LOW_STOCK_THRESHOLD } from '@/constants';
import { adminAll, adminList, adminRequest } from './adminApi';
import { apiQuery, apiRequest } from './apiClient';

export const productService = {
  list(query = {}, signal) {
    return apiRequest(apiQuery('/products', { ...query, sort: query.sort ?? 'newest', page: query.page ?? 1, size: query.size ?? 9 }), { signal });
  },
  filterOptions(signal) {
    return apiRequest('/products/filter-options', { signal });
  },
  facets(categoryId, signal) {
    return apiRequest(apiQuery('/products/facets', { categoryId }), { signal });
  },
  detail(id, signal) {
    return apiRequest('/products/' + encodeURIComponent(id), { signal });
  },
  related(id, limit = 4, signal) {
    return apiRequest(apiQuery('/products/' + encodeURIComponent(id) + '/related', { limit }), { signal });
  },
  home(signal) {
    return apiRequest('/home', { signal });
  },
  newArrivals(limit = 4, signal) {
    return apiRequest(apiQuery('/products/new-arrivals', { limit }), { signal });
  },
  featured(limit = 4, signal) {
    return apiRequest(apiQuery('/products/featured', { limit }), { signal });
  },
  bestSellers(limit = 4, signal) {
    return apiRequest(apiQuery('/products/best-sellers', { limit }), { signal });
  },
  async adminList(query, signal) {
    const page = await adminList('/products', { size: 8, ...query }, signal);
    return { page: { ...page, content: page.content.map(productRow) } };
  },
  async adminOptions(signal) {
    const products = (await adminAll('/products', {}, signal)).map(productRow);
    return {
      brands: [...new Set(products.map((p) => p.brand))].sort((a, b) => a.localeCompare(b)),
      summary: {
        total: products.length,
        active: products.filter((p) => p.status === 'ACTIVE').length,
        inactive: products.filter((p) => p.status === 'INACTIVE').length,
        lowStock: products.filter((p) => p.lowStock).length,
        outOfStock: products.filter((p) => p.totalStock === 0).length,
      },
    };
  },
  async brands(signal) {
    return (await this.adminOptions(signal)).brands;
  },
  async adminGet(id, signal) {
    const product = await adminRequest('/products/' + encodeURIComponent(id), { signal });
    return { product, categoryName: product.categoryName };
  },
  save(body, id) {
    return adminRequest('/products' + (id ? '/' + encodeURIComponent(id) : ''), { method: id ? 'PUT' : 'POST', body });
  },
  setStatus(id, status) {
    return adminRequest('/products/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: { status } });
  },
  async inventory({ filter, ...query }, signal) {
    const selection = {
      all: {},
      in: { status: 'ACTIVE', availability: 'IN_STOCK' },
      low: { status: 'ACTIVE', availability: 'LOW_STOCK' },
      out: { status: 'ACTIVE', availability: 'OUT_OF_STOCK' },
      inactive: { status: 'INACTIVE' },
    }[filter] ?? {};
    const page = await adminList('/inventory', { size: 10, ...query, ...selection }, signal);
    return { page };
  },
  async inventorySummary(query, signal) {
    const rows = await adminAll('/inventory', query, signal);
    const active = rows.filter((v) => v.status === 'ACTIVE');
    return {
      counts: {
        all: rows.length,
        in: active.filter((v) => v.availability === 'IN_STOCK').length,
        low: active.filter((v) => v.availability === 'LOW_STOCK').length,
        out: active.filter((v) => v.availability === 'OUT_OF_STOCK').length,
        inactive: rows.length - active.length,
      },
      totalUnits: active.filter((v) => v.productStatus === 'ACTIVE').reduce((sum, v) => sum + v.stock, 0),
    };
  },
  updateStock(productId, sku, stock, expectedStock) {
    return adminRequest('/products/' + encodeURIComponent(productId) + '/variants/' + encodeURIComponent(sku) + '/stock', {
      method: 'PATCH', body: { stock, expectedStock },
    });
  },
};

function productRow(product) {
  const active = product.variants.filter((v) => v.status === 'ACTIVE');
  return {
    ...product,
    image: product.images?.[0],
    variantCount: product.variants.length,
    totalStock: active.reduce((sum, v) => sum + v.stock, 0),
    lowStock: active.some((v) => v.stock > 0 && v.stock <= LOW_STOCK_THRESHOLD),
  };
}

export function validProductImage(value) {
  if (value.length > 2048 || /[\\\s]/.test(value)) return false;
  if (value.startsWith('/uploads/')) return /^\/uploads\/products\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.(jpe?g|png|webp)$/i.test(value) && !value.includes('..');
  try {
    const url = new URL(value, 'http://localhost');
    if (value.startsWith('/images/')) return !decodeURIComponent(value.split(/[?#]/)[0]).split('/').includes('..');
    return /^https?:\/\//i.test(value) && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validateProductPayload(p) {
  const errors = {};
  if (!p.name.trim() || p.name.length > 120) errors.name = 'Nhập tên sản phẩm (tối đa 120 ký tự).';
  if (!p.brand.trim() || p.brand.length > 80) errors.brand = 'Nhập thương hiệu (tối đa 80 ký tự).';
  if (!p.categoryId) errors.categoryId = 'Vui lòng chọn danh mục.';
  if (!p.gender) errors.gender = 'Vui lòng chọn giới tính.';
  if (!Number.isSafeInteger(p.price) || p.price <= 0) errors.price = 'Giá bán phải là số nguyên dương hợp lệ.';
  if (p.description.length > 5000) errors.description = 'Mô tả tối đa 5000 ký tự.';
  if (p.images.length > 24 || p.images.some((image) => !validProductImage(image))) errors.images = 'Tối đa 24 ảnh, sử dụng đường dẫn ảnh hợp lệ.';
  if (!p.variants.length || p.variants.length > 300) errors.variants = 'Cần từ 1 đến 300 biến thể.';
  else if (p.status === 'ACTIVE' && !p.variants.some((v) => v.status === 'ACTIVE')) errors.variants = 'Sản phẩm đang bán cần biến thể hoạt động.';
  const skus = new Set();
  const pairs = new Set();
  p.variants.forEach((v, i) => {
    const prefix = 'variants.' + i + '.';
    if (!v.sku || v.sku.length > 80 || skus.has(v.sku)) errors[prefix + 'sku'] = 'SKU bắt buộc, tối đa 80 ký tự và duy nhất.';
    if (!(v.size >= 35 && v.size <= 46)) errors[prefix + 'size'] = 'Size từ 35 đến 46.';
    const pair = v.size + '|' + v.color.toLocaleLowerCase('vi');
    if (!v.color || v.color.length > 60 || pairs.has(pair)) errors[prefix + 'color'] = 'Màu bắt buộc, tối đa 60 ký tự, cặp size – màu duy nhất.';
    if (!Number.isInteger(v.stock) || v.stock < 0 || v.stock > 2147483647) errors[prefix + 'stock'] = 'Tồn kho phải là số nguyên không âm hợp lệ.';
    skus.add(v.sku);
    pairs.add(pair);
  });
  return errors;
}
