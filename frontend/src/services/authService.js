import { validateEmail, validateFullName, validatePassword, validatePhone } from '@/utils/validation';
import { commit, notify, store } from './db';
import { ApiError, nowIso, request } from './http';
import { objectId } from './ids';
import { mockHash } from './security';
import { clearSession, requireUser, sessionUser, toPublicUser, writeSession } from './session';
import { cartService } from './cartService';
export const authService = {
  /** Synchronous principal lookup (equivalent to decoding the JWT on the client). */
  currentUser() {
    const u = sessionUser();
    return u ? toPublicUser(u) : null;
  },

  /** POST /api/auth/login */
  login(email, password) {
    return request(() => {
      const user = store.db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!user || user.passwordHash !== mockHash(password)) {
        throw new ApiError('INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
      }
      if (user.status === 'LOCKED') {
        throw new ApiError('ACCOUNT_LOCKED', 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ hotline 1900 6868 để được hỗ trợ.');
      }
      writeSession(user._id);
      if (user.role === 'CUSTOMER') cartService._mergeGuestCart(user._id);
      notify();
      return toPublicUser(user);
    }, 550);
  },

  /** POST /api/auth/register — public registration always creates a CUSTOMER. */
  register(payload) {
    return request(() => {
      const fieldErrors = {};
      const e1 = validateFullName(payload.fullName);
      const e2 = validateEmail(payload.email);
      const e3 = validatePhone(payload.phone);
      const e4 = validatePassword(payload.password);
      if (e1) fieldErrors.fullName = e1;
      if (e2) fieldErrors.email = e2;
      if (e3) fieldErrors.phone = e3;
      if (e4) fieldErrors.password = e4;
      if (Object.keys(fieldErrors).length) throw new ApiError('VALIDATION_ERROR', 'Thông tin chưa hợp lệ.', fieldErrors);
      const email = payload.email.trim().toLowerCase();
      if (store.db.users.some((u) => u.email.toLowerCase() === email)) {
        throw new ApiError('EMAIL_EXISTS', 'Email này đã được đăng ký.', { email: 'Email này đã được đăng ký. Vui lòng dùng email khác.' });
      }
      const now = nowIso();
      const user = {
        _id: objectId(),
        fullName: payload.fullName.trim(),
        email,
        passwordHash: mockHash(payload.password),
        phone: payload.phone.replace(/\s/g, ''),
        role: 'CUSTOMER',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      };
      store.db.users.push(user);
      store.db.carts.push({ _id: objectId(), userId: user._id, items: [], updatedAt: now });
      commit();
      return toPublicUser(user);
    }, 650);
  },

  logout() {
    clearSession();
    notify();
  },

  /** PUT /api/users/me */
  updateProfile(data) {
    return request(() => {
      const user = requireUser();
      const fieldErrors = {};
      const e1 = validateFullName(data.fullName);
      const e2 = validatePhone(data.phone);
      if (e1) fieldErrors.fullName = e1;
      if (e2) fieldErrors.phone = e2;
      if (Object.keys(fieldErrors).length) throw new ApiError('VALIDATION_ERROR', 'Thông tin chưa hợp lệ.', fieldErrors);
      user.fullName = data.fullName.trim();
      user.phone = data.phone.replace(/\s/g, '');
      user.updatedAt = nowIso();
      commit();
      return toPublicUser(user);
    });
  },

  /** PUT /api/users/me/password */
  changePassword(data) {
    return request(() => {
      const user = requireUser();
      if (user.passwordHash !== mockHash(data.currentPassword)) {
        throw new ApiError('INVALID_PASSWORD', 'Mật khẩu hiện tại không đúng.', { currentPassword: 'Mật khẩu hiện tại không đúng' });
      }
      const err = validatePassword(data.newPassword);
      if (err) throw new ApiError('VALIDATION_ERROR', err, { newPassword: err });
      if (data.newPassword === data.currentPassword) {
        throw new ApiError('VALIDATION_ERROR', 'Mật khẩu mới phải khác mật khẩu hiện tại.', { newPassword: 'Mật khẩu mới phải khác mật khẩu hiện tại' });
      }
      user.passwordHash = mockHash(data.newPassword);
      user.updatedAt = nowIso();
      commit();
      return true;
    }, 450);
  },
};
