export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_RE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

export function validateEmail(v) {
  if (!v.trim()) return 'Vui lòng nhập email';
  if (!EMAIL_RE.test(v.trim())) return 'Email không hợp lệ';
}

export function validatePhone(v) {
  if (!v.trim()) return 'Vui lòng nhập số điện thoại';
  if (!PHONE_RE.test(v.replace(/\s/g, ''))) return 'Số điện thoại không hợp lệ (VD: 0912345678)';
}

export function validatePassword(v) {
  if (!v) return 'Vui lòng nhập mật khẩu';
  if (v.length < 8) return 'Mật khẩu phải có ít nhất 8 ký tự';
  if (new TextEncoder().encode(v).length > 72) return 'Mật khẩu không được vượt quá 72 byte UTF-8';
}

export function validateFullName(v) {
  if (!v.trim()) return 'Vui lòng nhập họ và tên';
  if (v.trim().length < 2) return 'Họ và tên quá ngắn';
}
