import { apiRequest } from './apiClient';

export const authService = {
  login(email, password) {
    return apiRequest('/auth/login', { method: 'POST', body: { email: email.trim().toLowerCase(), password } });
  },
  register({ fullName, email, phone, password }) {
    return apiRequest('/auth/register', { method: 'POST', body: { fullName: fullName.trim(), email: email.trim().toLowerCase(), phone: phone.replace(/\s/g, ''), password } });
  },
  currentUser(signal) {
    return apiRequest('/users/me', { auth: true, signal });
  },
  updateProfile({ fullName, phone }) {
    return apiRequest('/users/me', { auth: true, method: 'PUT', includeHeaders: true, body: { fullName: fullName.trim(), phone: phone.replace(/\s/g, '') } });
  },
  changePassword({ currentPassword, newPassword }) {
    return apiRequest('/users/me/password', { auth: true, method: 'PUT', body: { currentPassword, newPassword } });
  },
};
