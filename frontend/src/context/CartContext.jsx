import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { cartService } from '@/services/cartService';
import { ApiError } from '@/services/ApiError';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user, isCustomer } = useAuth();
  const userId = isCustomer ? user._id : null;
  const result = useAsync((signal) => userId ? cartService.get(signal) : Promise.resolve(undefined), [userId]);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const reload = result.reload;

  const mutate = useCallback(async (operation) => {
    if (!userId) throw new ApiError('UNAUTHORIZED', 'Vui lòng đăng nhập bằng tài khoản khách hàng.');
    if (lock.current) throw new ApiError('CART_BUSY', 'Giỏ hàng đang được cập nhật.');
    lock.current = true;
    setBusy(true);
    try {
      return await operation();
    } finally {
      lock.current = false;
      setBusy(false);
      // Read the latest cart even when a write returned a conflict or failed over the network.
      reload();
    }
  }, [userId, reload]);

  const value = {
    ...result,
    busy,
    add: (...args) => mutate(() => cartService.add(...args)),
    setQuantity: (...args) => mutate(() => cartService.setQuantity(...args)),
    remove: (...args) => mutate(() => cartService.remove(...args)),
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart must be used within CartProvider');
  return cart;
}
