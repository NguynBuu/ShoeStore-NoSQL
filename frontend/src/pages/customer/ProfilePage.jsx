import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { CalendarDays, KeyRound, Mail, Package, PencilLine, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useDocumentTitle } from '@/hooks/useAsync';
import { formatDate, initials } from '@/utils/format';
import Button, { LinkButton } from '@/components/ui/Button';
import { PasswordField } from '@/components/ui/Field';

export default function ProfilePage() {
  useDocumentTitle('Tài khoản của tôi');
  const { user } = useAuth();
  const location = useLocation();
  useEffect(() => {
    if (location.hash === '#password') document.getElementById('password')?.scrollIntoView({ behavior: 'smooth' });
  }, [location.hash]);
  if (!user) return null;
  const rows = [
    { icon: UserRound, label: 'Họ và tên', value: user.fullName },
    { icon: Mail, label: 'Email', value: user.email },
    { icon: Phone, label: 'Số điện thoại', value: user.phone },
    { icon: CalendarDays, label: 'Ngày tạo tài khoản', value: formatDate(user.createdAt) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[34px] font-semibold sm:text-[38px]">Tài khoản của tôi</h1>
        <p className="mt-1 text-sm text-muted">Thông tin tài khoản từ hệ thống. Cập nhật hồ sơ sẽ được kết nối ở giai đoạn sau.</p>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-5 bg-brand-gradient-soft p-6">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-gradient font-display text-[28px] font-semibold text-primary ring-4 ring-white">{initials(user.fullName)}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xl font-semibold text-ink">{user.fullName}</p>
            <p className="text-sm text-muted">{user.email}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-primary">
              <ShieldCheck size={13} /> Khách hàng
            </p>
          </div>
          <Button variant="outline" icon={<PencilLine size={16} />} disabled>Chỉnh sửa thông tin</Button>
        </div>
        <dl className="grid gap-px bg-line-soft sm:grid-cols-2">
            {rows.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center gap-3.5 bg-white px-6 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream text-primary">
                  <Icon size={18} />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="truncate text-sm font-semibold text-ink">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div id="password" className="card scroll-mt-28 space-y-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blush text-[#8a4238]">
              <KeyRound size={18} />
            </span>
            <div>
              <h2 className="font-semibold">Đổi mật khẩu</h2>
              <p className="text-xs text-muted">Đổi mật khẩu sẽ được kết nối ở giai đoạn sau.</p>
            </div>
          </div>
          <PasswordField label="Mật khẩu hiện tại" value="" disabled />
          <div className="grid gap-4 sm:grid-cols-2">
            <PasswordField label="Mật khẩu mới" value="" disabled />
            <PasswordField label="Xác nhận mật khẩu mới" value="" disabled />
          </div>
          <Button disabled>
            Cập nhật mật khẩu
          </Button>
        </div>

        <div className="card flex flex-col justify-between bg-brand-gradient-soft p-6">
          <div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-primary shadow-soft">
              <Package size={18} />
            </span>
            <h2 className="mt-4 font-semibold">Đơn hàng của tôi</h2>
            <p className="mt-1 text-sm text-muted">
              Lịch sử đơn hàng sẽ được kết nối ở giai đoạn sau.
            </p>
          </div>
          <LinkButton to="/account/orders" variant="primary" className="mt-5 self-start">
            Xem lịch sử đơn hàng
          </LinkButton>
        </div>
      </div>
    </div>
  );
}
