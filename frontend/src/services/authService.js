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
};
