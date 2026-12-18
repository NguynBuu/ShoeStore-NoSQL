import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Lock, Mail, Phone, UserRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useDocumentTitle } from '@/hooks/useAsync';
import { PageLoader } from '@/components/ui/States';
import { cn } from '@/utils/format';
import { validateEmail, validateFullName, validatePassword, validatePhone } from '@/utils/validation';
import Button from '@/components/ui/Button';
import { PasswordField, TextField } from '@/components/ui/Field';
import Logo from '@/components/layout/Logo';
import AuthShell from './AuthShell';
function strength(pw) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 10) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

export default function RegisterPage() {
  useDocumentTitle('Đăng ký');
  const { user, register, loading: restoring } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  if (restoring) return <PageLoader label="Đang xác minh phiên đăng nhập…" />;
  if (user) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/'} replace />;

  const validateField = (k, f = form) => {
    switch (k) {
      case 'fullName':
        return validateFullName(f.fullName);
      case 'email':
        return validateEmail(f.email);
      case 'phone':
        return validatePhone(f.phone);
      case 'password':
        return validatePassword(f.password);
      case 'confirm':
        return !f.confirm ? 'Vui lòng xác nhận mật khẩu' : f.confirm !== f.password ? 'Mật khẩu xác nhận không khớp' : undefined;
    }
  };

  const set = (k) => (e) => {
    const next = { ...form, [k]: e.target.value };
    setForm(next);
    if (errors[k]) setErrors((x) => ({ ...x, [k]: validateField(k, next) }));
  };
  const blur = (k) => () => form[k] && setErrors((x) => ({ ...x, [k]: validateField(k) }));

  const submit = async (e) => {
    e.preventDefault();
    const keys = ['fullName', 'email', 'phone', 'password', 'confirm'];
    const next = Object.fromEntries(keys.map((k) => [k, validateField(k)]));
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setLoading(true);
    try {
      await register({ fullName: form.fullName, email: form.email, phone: form.phone, password: form.password });
      toast.success('Đăng ký thành công!', 'Tài khoản khách hàng của bạn đã được tạo.');
      const redirect = params.get('redirect');
      navigate(`/login?registered=1&email=${encodeURIComponent(form.email.trim().toLowerCase())}${redirect ? `&redirect=${encodeURIComponent(redirect)}` : ''}`);
    } catch (err) {
      const apiErr = err;
      if (apiErr.fieldErrors) setErrors((x) => ({ ...x, ...apiErr.fieldErrors }));
      if (apiErr.code === 'DUPLICATE_EMAIL') setErrors((x) => ({ ...x, email: apiErr.message }));
      toast.error('Không thể đăng ký', apiErr.message);
      setLoading(false);
    }
  };

  const s = strength(form.password);
  const strengthLabel = ['Rất yếu', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'][s];

  return (
    <AuthShell quote={{ title: 'Bắt đầu hành trình phong cách.', text: 'Tạo tài khoản để đặt hàng nhanh hơn, theo dõi trạng thái đơn và đánh giá sản phẩm đã mua.' }}>
      <Logo className="lg:hidden" />
      <h1 className="mt-6 font-display text-[34px] font-semibold text-ink lg:mt-0">Tạo tài khoản</h1>
      <p className="mt-2 text-sm text-muted">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Đăng nhập
        </Link>
      </p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <TextField label="Họ và tên" required autoComplete="name" placeholder="Nguyễn Văn A" icon={<UserRound size={17} />} value={form.fullName} onChange={set('fullName')} onBlur={blur('fullName')} error={errors.fullName} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Email" required type="email" autoComplete="email" placeholder="ban@email.com" icon={<Mail size={17} />} value={form.email} onChange={set('email')} onBlur={blur('email')} error={errors.email} />
          <TextField label="Số điện thoại" required type="tel" autoComplete="tel" placeholder="0912345678" icon={<Phone size={17} />} value={form.phone} onChange={set('phone')} onBlur={blur('phone')} error={errors.phone} />
        </div>
        <div>
          <PasswordField label="Mật khẩu" required autoComplete="new-password" placeholder="Tối thiểu 8 ký tự" icon={<Lock size={17} />} value={form.password} onChange={set('password')} onBlur={blur('password')} error={errors.password} />
          {form.password && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex flex-1 gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={cn('h-1 flex-1 rounded-full transition', i < s ? (s <= 1 ? 'bg-danger' : s === 2 ? 'bg-[#d08a1f]' : 'bg-success') : 'bg-line')} />
                ))}
              </div>
              <span className="text-xs text-muted">{strengthLabel}</span>
            </div>
          )}
        </div>
        <PasswordField label="Xác nhận mật khẩu" required autoComplete="new-password" placeholder="Nhập lại mật khẩu" icon={<Lock size={17} />} value={form.confirm} onChange={set('confirm')} onBlur={blur('confirm')} error={errors.confirm} />
        <Button type="submit" size="lg" block loading={loading}>
          Đăng ký
        </Button>
        <p className="text-center text-xs text-muted">Tài khoản đăng ký công khai luôn là tài khoản khách hàng.</p>
      </form>
    </AuthShell>
  );
}
