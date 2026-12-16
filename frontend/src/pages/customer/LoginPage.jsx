import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { AlertCircle, CheckCircle2, Lock, Mail, UserRoundCheck } from 'lucide-react';
import { DEMO_ACCOUNTS } from '@/data/seed';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useDocumentTitle } from '@/hooks/useAsync';
import { ApiError } from '@/services/http';
import { validateEmail } from '@/utils/validation';
import Button from '@/components/ui/Button';
import { PasswordField, TextField } from '@/components/ui/Field';
import Logo from '@/components/layout/Logo';
import AuthShell from './AuthShell';

function safeRedirect(raw, role) {
  const r = raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : null;
  if (role === 'ADMIN') return r?.startsWith('/admin') ? r : '/admin';
  return r && !r.startsWith('/admin') ? r : '/';
}

export default function LoginPage() {
  useDocumentTitle('Đăng nhập');
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [loading, setLoading] = useState(false);
  const registered = params.get('registered') === '1';

  if (user && !loading) return <Navigate to={safeRedirect(params.get('redirect'), user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const next = { email: validateEmail(email), password: password ? undefined : 'Vui lòng nhập mật khẩu' };
    setErrors(next);
    setServerError(null);
    if (next.email || next.password) return;
    setLoading(true);
    try {
      const u = await login(email, password);
      toast.success(`Xin chào, ${u.fullName}!`, u.role === 'ADMIN' ? 'Chuyển đến trang quản trị.' : 'Chúc bạn mua sắm vui vẻ.');
      navigate(safeRedirect(params.get('redirect'), u.role), { replace: true });
    } catch (err) {
      const apiErr = err;
      setServerError({ code: apiErr.code, message: apiErr.message });
      setLoading(false);
    }
  };

  return (
    <AuthShell quote={{ title: 'Chào mừng trở lại.', text: 'Đăng nhập để theo dõi đơn hàng, quản lý giỏ hàng và chia sẻ đánh giá về những đôi giày bạn yêu thích.' }}>
      <Logo className="lg:hidden" />
      <h1 className="mt-6 font-display text-[34px] font-semibold text-ink lg:mt-0">Đăng nhập</h1>
      <p className="mt-2 text-sm text-muted">
        Chưa có tài khoản?{' '}
        <Link to={`/register${params.get('redirect') ? `?redirect=${encodeURIComponent(params.get('redirect'))}` : ''}`} className="font-semibold text-primary hover:underline">
          Đăng ký ngay
        </Link>
      </p>

      {registered && !serverError && (
        <div className="mt-6 flex gap-3 rounded-xl border border-success/20 bg-success-soft px-4 py-3 text-sm text-success" role="status">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <span>Đăng ký tài khoản thành công! Vui lòng đăng nhập để tiếp tục.</span>
        </div>
      )}
      {serverError && (
        <div
          role="alert"
          className={
            serverError.code === 'ACCOUNT_LOCKED'
              ? 'mt-6 flex gap-3 rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-warning'
              : 'mt-6 flex gap-3 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger'
          }
        >
          {serverError.code === 'ACCOUNT_LOCKED' ? <Lock size={18} className="mt-0.5 shrink-0" /> : <AlertCircle size={18} className="mt-0.5 shrink-0" />}
          <span>
            <span className="block font-semibold">{serverError.code === 'ACCOUNT_LOCKED' ? 'Tài khoản đã bị khóa' : 'Đăng nhập không thành công'}</span>
            {serverError.message}
          </span>
        </div>
      )}

      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="ban@email.com"
          icon={<Mail size={17} />}
          value={email}
          error={errors.email}
          onChange={(e) => {
            setEmail(e.target.value);
            setErrors((x) => ({ ...x, email: undefined }));
          }}
          required
        />
        <PasswordField
          label="Mật khẩu"
          autoComplete="current-password"
          placeholder="Nhập mật khẩu"
          icon={<Lock size={17} />}
          value={password}
          error={errors.password}
          onChange={(e) => {
            setPassword(e.target.value);
            setErrors((x) => ({ ...x, password: undefined }));
          }}
          required
        />
        <Button type="submit" size="lg" block loading={loading}>
          Đăng nhập
        </Button>
      </form>

      <div className="mt-8 rounded-card border border-dashed border-line bg-cream/60 p-4">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <UserRoundCheck size={16} className="text-primary" /> Tài khoản demo (chỉ dùng cho bản mẫu)
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {DEMO_ACCOUNTS.map((a) => (
            <button
              key={a.email}
              type="button"
              onClick={() => {
                setEmail(a.email);
                setPassword(a.password);
                setErrors({});
                setServerError(null);
              }}
              className="rounded-xl border border-line bg-white px-3 py-2 text-left transition hover:border-primary"
            >
              <span className="block text-xs font-semibold text-primary">{a.label}</span>
              <span className="block truncate text-[11px] text-muted">{a.email}</span>
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-[11px] leading-snug text-muted">Xác thực ở bản mẫu chỉ mang tính minh họa. Bảo mật thực tế (BCrypt, JWT) do backend Spring Boot đảm nhiệm.</p>
      </div>
    </AuthShell>
  );
}
