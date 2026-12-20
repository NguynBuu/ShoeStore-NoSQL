import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { CalendarDays, KeyRound, Mail, Package, PencilLine, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { orderService } from '@/services/orderService';
import { formatDate, initials } from '@/utils/format';
import { validateFullName, validatePassword, validatePhone } from '@/utils/validation';
import Button, { LinkButton } from '@/components/ui/Button';
import { PasswordField, TextField } from '@/components/ui/Field';

export default function ProfilePage() {
  useDocumentTitle('Tài khoản của tôi');
  const { user, updateProfile, changePassword } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const location = useLocation();
  const orders = useAsync((signal) => orderService.listMine({ page: 1, size: 1 }, signal), [user?._id]);
  const [editing, setEditing] = useState(false);
  const [info, setInfo] = useState({ fullName: user?.fullName ?? '', phone: user?.phone ?? '' });
  const [infoErr, setInfoErr] = useState({});
  const [savingInfo, setSavingInfo] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErr, setPwErr] = useState({});
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (location.hash === '#password') setTimeout(() => document.getElementById('password')?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, [location.hash]);

  if (!user) return null;

  const saveInfo = async (e) => {
    e.preventDefault();
    const errs = { fullName: validateFullName(info.fullName), phone: validatePhone(info.phone) };
    setInfoErr(errs);
    if (errs.fullName || errs.phone) return;
    setSavingInfo(true);
    try {
      await updateProfile(info);
      toast.success('Đã cập nhật thông tin cá nhân');
      setEditing(false);
    } catch (err) {
      const a = err;
      if (a.fieldErrors) setInfoErr(a.fieldErrors);
      toast.error('Không thể cập nhật', a.message);
    } finally {
      setSavingInfo(false);
    }
  };

  const savePw = async (e) => {
    e.preventDefault();
    const errs = {
      currentPassword: pw.currentPassword ? undefined : 'Vui lòng nhập mật khẩu hiện tại',
      newPassword: validatePassword(pw.newPassword),
      confirm: pw.confirm !== pw.newPassword ? 'Mật khẩu xác nhận không khớp' : undefined,
    };
    setPwErr(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSavingPw(true);
    try {
      await changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      toast.success('Đổi mật khẩu thành công', 'Hãy dùng mật khẩu mới cho lần đăng nhập tiếp theo.');
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      navigate('/login', { replace: true });
    } catch (err) {
      const a = err;
      if (a.fieldErrors) setPwErr(a.fieldErrors);
      toast.error('Không thể đổi mật khẩu', a.message);
    } finally {
      setSavingPw(false);
    }
  };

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
        <p className="mt-1 text-sm text-muted">Quản lý thông tin cá nhân và bảo mật tài khoản.</p>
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
          {!editing && (
            <Button variant="outline" icon={<PencilLine size={16} />} onClick={() => { setInfo({ fullName: user.fullName, phone: user.phone }); setInfoErr({}); setEditing(true); }}>
              Chỉnh sửa thông tin
            </Button>
          )}
        </div>
        {editing ? (
          <form onSubmit={saveInfo} noValidate className="grid gap-4 p-6 sm:grid-cols-2">
            <TextField label="Họ và tên" required value={info.fullName} onChange={(e) => setInfo((x) => ({ ...x, fullName: e.target.value }))} error={infoErr.fullName} />
            <TextField label="Số điện thoại" required type="tel" value={info.phone} onChange={(e) => setInfo((x) => ({ ...x, phone: e.target.value }))} error={infoErr.phone} />
            <TextField label="Email" value={user.email} disabled hint="Email dùng để đăng nhập và không thể thay đổi." className="sm:col-span-2" />
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" loading={savingInfo}>
                Lưu thay đổi
              </Button>
              <Button variant="ghost" onClick={() => setEditing(false)} disabled={savingInfo}>
                Hủy
              </Button>
            </div>
          </form>
        ) : (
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
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <form id="password" onSubmit={savePw} noValidate className="card scroll-mt-28 space-y-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blush text-[#8a4238]">
              <KeyRound size={18} />
            </span>
            <div>
              <h2 className="font-semibold">Đổi mật khẩu</h2>
              <p className="text-xs text-muted">Mật khẩu mới tối thiểu 8 ký tự.</p>
            </div>
          </div>
          <PasswordField label="Mật khẩu hiện tại" required autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((x) => ({ ...x, currentPassword: e.target.value }))} error={pwErr.currentPassword} />
          <div className="grid gap-4 sm:grid-cols-2">
            <PasswordField label="Mật khẩu mới" required autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((x) => ({ ...x, newPassword: e.target.value }))} error={pwErr.newPassword} />
            <PasswordField label="Xác nhận mật khẩu mới" required autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((x) => ({ ...x, confirm: e.target.value }))} error={pwErr.confirm} />
          </div>
          <Button type="submit" loading={savingPw}>
            Cập nhật mật khẩu
          </Button>
        </form>

        <div className="card flex flex-col justify-between bg-brand-gradient-soft p-6">
          <div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-primary shadow-soft">
              <Package size={18} />
            </span>
            <h2 className="mt-4 font-semibold">Đơn hàng của tôi</h2>
            {orders.error ? <p className="mt-1 text-sm text-danger">{orders.error.message} <button className="underline" onClick={orders.reload}>Thử lại</button></p> : <p className="mt-1 text-sm text-muted">
              Bạn có <span className="font-semibold text-ink">{orders.data?.total ?? '…'}</span> đơn hàng, trong đó{' '}
              <span className="font-semibold text-ink">{orders.data ? orders.data.counts.PENDING + orders.data.counts.CONFIRMED + orders.data.counts.SHIPPING : '…'}</span> đơn đang xử lý.
            </p>}
          </div>
          <LinkButton to="/account/orders" variant="primary" className="mt-5 self-start">
            Xem lịch sử đơn hàng
          </LinkButton>
        </div>
      </div>
    </div>
  );
}
