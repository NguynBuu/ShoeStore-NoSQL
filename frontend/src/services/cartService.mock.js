import { SHIPPING_FEE } from '@/constants';
import { commit, store } from './db';
import { ApiError, nowIso, request } from './http';
import { objectId } from './ids';
import { sessionUser } from './session';
import { isCategoryActive } from './catalog';
function resolveOwner() {
  const u = sessionUser();
  if (!u) return { kind: 'guest', key: 'guest' };
  if (u.role === 'ADMIN') return { kind: 'admin', key: u._id };
  return { kind: 'user', key: u._id, user: u };
}

function cartDoc(userId) {
  let cart = store.db.carts.find((c) => c.userId === userId);
  if (!cart) {
    cart = { _id: objectId(), userId, items: [], updatedAt: nowIso() };
    store.db.carts.push(cart);
  }
  return cart;
}

function itemsOf(owner) {
  if (owner.kind === 'guest') return store.client.guestCart;
  if (owner.kind === 'admin') return [];
  return cartDoc(owner.key).items;
}

function setItems(owner, items) {
  if (owner.kind === 'guest') store.client.guestCart = items;
  else if (owner.kind === 'user') {
    const c = cartDoc(owner.key);
    c.items = items;
    c.updatedAt = nowIso();
  }
}

function snapshots(key) {
  store.client.cartPrices[key] ??= {};
  return store.client.cartPrices[key];
}

/** Validates a cart item against current catalogue data (shared by cart and checkout). */
export function evaluateLine(item, ownerKey) {
  const p = store.db.products.find((x) => x._id === item.productId);
  const v = p?.variants.find((x) => x.sku === item.sku);
  const price = p?.price ?? 0;
  const snap = store.client.cartPrices[ownerKey]?.[item.sku];
  let issue = null;
  if (!p || p.status === 'DELETED') issue = { type: 'PRODUCT_NOT_FOUND', message: 'Sản phẩm không còn tồn tại' };
  else if (p.status !== 'ACTIVE') issue = { type: 'PRODUCT_INACTIVE', message: 'Sản phẩm đã ngừng kinh doanh' };
  else if (!isCategoryActive(p.categoryId)) issue = { type: 'CATEGORY_INACTIVE', message: 'Danh mục của sản phẩm đang tạm ngừng kinh doanh' };
  else if (!v || v.status !== 'ACTIVE') issue = { type: 'VARIANT_UNAVAILABLE', message: 'Phân loại size/màu này đã ngừng bán' };
  else if (v.stock <= 0) issue = { type: 'OUT_OF_STOCK', message: 'Phân loại này đã hết hàng' };
  else if (item.quantity > v.stock) issue = { type: 'INSUFFICIENT_STOCK', message: `Chỉ còn ${v.stock} sản phẩm, vui lòng giảm số lượng` };
  return {
    productId: item.productId,
    sku: item.sku,
    quantity: item.quantity,
    name: p?.name ?? 'Sản phẩm không xác định',
    brand: p?.brand ?? '',
    image: p?.images[0] ?? '',
    price,
    size: v?.size ?? null,
    color: v?.color ?? null,
    stock: v && v.status === 'ACTIVE' ? v.stock : 0,
    issue,
    previousPrice: snap != null && p && snap !== price ? snap : null,
    lineTotal: price * item.quantity,
  };
}

function buildView(owner) {
  const items = itemsOf(owner).map((i) => evaluateLine(i, owner.key));
  const valid = items.filter((i) => !i.issue);
  const subtotal = valid.reduce((s, i) => s + i.lineTotal, 0);
  const shippingFee = valid.length ? SHIPPING_FEE : 0;
  return {
    items,
    subtotal,
    shippingFee,
    total: subtotal + shippingFee,
    totalQuantity: items.reduce((s, i) => s + i.quantity, 0),
    hasIssues: items.some((i) => i.issue),
    isAdmin: owner.kind === 'admin',
  };
}

function assertCanShop(owner) {
  if (owner.kind === 'admin') throw new ApiError('FORBIDDEN', 'Tài khoản quản trị không thể mua hàng.');
}

export const cartService = {
  /** GET /api/cart — adding to cart never reserves or decreases inventory. */
  get() {
    return request(() => buildView(resolveOwner()), 200);
  },

  /** Synchronous badge count for the header. */
  countSync() {
    return itemsOf(resolveOwner()).reduce((s, i) => s + i.quantity, 0);
  },

  /** POST /api/cart/items — same SKU increases quantity; different variants are separate lines. */
  add(productId, sku, quantity) {
    return request(() => {
      const owner = resolveOwner();
      assertCanShop(owner);
      const p = store.db.products.find((x) => x._id === productId);
      if (!p || p.status !== 'ACTIVE' || !isCategoryActive(p.categoryId)) {
        throw new ApiError('PRODUCT_UNAVAILABLE', 'Sản phẩm hiện không còn kinh doanh.');
      }
      const v = p.variants.find((x) => x.sku === sku);
      if (!v || v.status !== 'ACTIVE') throw new ApiError('VARIANT_UNAVAILABLE', 'Phân loại này hiện không còn bán.');
      if (v.stock <= 0) throw new ApiError('OUT_OF_STOCK', 'Phân loại này đã hết hàng.');
      if (!Number.isInteger(quantity) || quantity < 1) throw new ApiError('VALIDATION_ERROR', 'Số lượng không hợp lệ.');
      const items = [...itemsOf(owner)];
      const existing = items.find((i) => i.sku === sku);
      const next = (existing?.quantity ?? 0) + quantity;
      if (next > v.stock) {
        throw new ApiError(
          'INSUFFICIENT_STOCK',
          existing
            ? `Chỉ còn ${v.stock} sản phẩm. Giỏ hàng của bạn đã có ${existing.quantity} sản phẩm này.`
            : `Chỉ còn ${v.stock} sản phẩm cho phân loại này.`,
        );
      }
      if (existing) existing.quantity = next;
      else items.push({ productId, sku, quantity });
      setItems(owner, items);
      snapshots(owner.key)[sku] = p.price;
      commit();
      return { totalQuantity: items.reduce((s, i) => s + i.quantity, 0) };
    }, 300);
  },

  /** PUT /api/cart/items/{sku} */
  setQuantity(sku, quantity) {
    return request(() => {
      const owner = resolveOwner();
      assertCanShop(owner);
      const items = itemsOf(owner);
      const item = items.find((i) => i.sku === sku);
      if (!item) throw new ApiError('NOT_FOUND', 'Sản phẩm không có trong giỏ hàng.');
      if (!Number.isInteger(quantity) || quantity < 1) throw new ApiError('VALIDATION_ERROR', 'Số lượng tối thiểu là 1.');
      const v = store.db.products.find((p) => p._id === item.productId)?.variants.find((x) => x.sku === sku);
      if (quantity > item.quantity && v && quantity > v.stock) {
        throw new ApiError('INSUFFICIENT_STOCK', `Chỉ còn ${v.stock} sản phẩm cho phân loại này.`);
      }
      item.quantity = quantity;
      setItems(owner, [...items]);
      commit();
      return buildView(owner);
    }, 180);
  },

  /** DELETE /api/cart/items/{sku} */
  remove(sku) {
    return request(() => {
      const owner = resolveOwner();
      setItems(owner, itemsOf(owner).filter((i) => i.sku !== sku));
      delete snapshots(owner.key)[sku];
      commit();
      return buildView(owner);
    }, 200);
  },

  /** Acknowledge a changed price so the notice disappears. */
  acceptPrice(sku) {
    return request(() => {
      const owner = resolveOwner();
      const item = itemsOf(owner).find((i) => i.sku === sku);
      const p = store.db.products.find((x) => x._id === item?.productId);
      if (p) snapshots(owner.key)[sku] = p.price;
      commit();
      return buildView(owner);
    }, 120);
  },

  /** Internal: move guest cart lines into the customer's cart after login. */
  _mergeGuestCart(userId) {
    const guest = store.client.guestCart;
    if (!guest.length) return;
    const cart = cartDoc(userId);
    const snaps = snapshots(userId);
    const guestSnaps = snapshots('guest');
    guest.forEach((g) => {
      const existing = cart.items.find((i) => i.sku === g.sku);
      if (existing) existing.quantity += g.quantity;
      else cart.items.push({ ...g });
      if (guestSnaps[g.sku] != null) snaps[g.sku] = guestSnaps[g.sku];
    });
    cart.updatedAt = nowIso();
    store.client.guestCart = [];
    store.client.cartPrices.guest = {};
    commit();
  },
};
