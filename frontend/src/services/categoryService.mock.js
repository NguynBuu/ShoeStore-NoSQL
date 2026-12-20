import { normalize } from '@/utils/format';
import { commit, store } from './db';
import { ApiError, nowIso, paginate, request } from './http';
import { objectId } from './ids';
import { requireUser } from './session';
function withCount(c, publicOnly) {
  const products = store.db.products.filter(
    (p) => p.categoryId === c._id && (publicOnly ? p.status === 'ACTIVE' : p.status !== 'DELETED'),
  );
  return { ...c, productCount: products.length, cover: products.find((p) => p.status === 'ACTIVE')?.images[0] ?? products[0]?.images[0] };
}

function assertUniqueName(name, exceptId) {
  const n = normalize(name);
  if (store.db.categories.some((c) => c._id !== exceptId && normalize(c.name) === n)) {
    throw new ApiError('DUPLICATE_NAME', 'Tên danh mục đã tồn tại.', { name: 'Tên danh mục đã tồn tại' });
  }
}

function validate(data) {
  const fieldErrors = {};
  if (!data.name.trim()) fieldErrors.name = 'Vui lòng nhập tên danh mục';
  else if (data.name.trim().length > 60) fieldErrors.name = 'Tên danh mục tối đa 60 ký tự';
  if (data.description.length > 300) fieldErrors.description = 'Mô tả tối đa 300 ký tự';
  if (Object.keys(fieldErrors).length) throw new ApiError('VALIDATION_ERROR', 'Thông tin chưa hợp lệ.', fieldErrors);
}

export const categoryService = {
  /** GET /api/categories — active categories only. */
  listPublic() {
    return request(() => store.db.categories.filter((c) => c.status === 'ACTIVE').map((c) => withCount(c, true)), 180);
  },
  /** GET /api/categories/{id} */
  getPublic(id) {
    return request(() => {
      const c = store.db.categories.find((x) => x._id === id);
      if (!c || c.status !== 'ACTIVE') throw new ApiError('NOT_FOUND', 'Danh mục không tồn tại hoặc đã ngừng hoạt động.');
      return withCount(c, true);
    });
  },

  /** GET /api/admin/categories */
  adminList(q) {
    return request(() => {
      requireUser('ADMIN');
      const text = normalize(q.q ?? '');
      const rows = store.db.categories
        .filter((c) => (!q.status || c.status === q.status) && (!text || normalize(c.name).includes(text) || c._id.includes(text)))
        .map((c) => withCount(c, false));
      return paginate(rows, q.page, q.size ?? 5);
    });
  },
  adminAll() {
    return request(() => store.db.categories.map((c) => withCount(c, false)), 120);
  },
  create(data) {
    return request(() => {
      requireUser('ADMIN');
      validate(data);
      assertUniqueName(data.name);
      const doc = { _id: objectId(), name: data.name.trim(), description: data.description.trim(), status: data.status, createdAt: nowIso() };
      store.db.categories.push(doc);
      commit();
      return doc;
    });
  },
  update(id, data) {
    return request(() => {
      requireUser('ADMIN');
      validate(data);
      assertUniqueName(data.name, id);
      const c = store.db.categories.find((x) => x._id === id);
      if (!c) throw new ApiError('NOT_FOUND', 'Không tìm thấy danh mục.');
      Object.assign(c, { name: data.name.trim(), description: data.description.trim(), status: data.status });
      commit();
      return c;
    });
  },
  setStatus(id, status) {
    return request(() => {
      requireUser('ADMIN');
      const c = store.db.categories.find((x) => x._id === id);
      if (!c) throw new ApiError('NOT_FOUND', 'Không tìm thấy danh mục.');
      c.status = status;
      commit();
      return c;
    });
  },
  /** Categories that still contain products (in any status) cannot be deleted. */
  remove(id) {
    return request(() => {
      requireUser('ADMIN');
      if (store.db.products.some((p) => p.categoryId === id)) {
        throw new ApiError('CATEGORY_HAS_PRODUCTS', 'Không thể xóa danh mục đang chứa sản phẩm. Hãy ẩn danh mục thay vì xóa.');
      }
      store.db.categories = store.db.categories.filter((c) => c._id !== id);
      commit();
      return true;
    });
  },
};
