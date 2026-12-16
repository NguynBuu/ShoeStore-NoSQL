import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { KeyRound, LogOut, Package, UserRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn, formatDate, initials } from '@/utils/format';
import { ConfirmDialog } from '@/components/ui/Modal';

const LINKS = [
  { to: '/account/profile', label: 'Thông tin cá nhân', icon: UserRound, end: true },
  { to: '/account/orders', label: 'Đơn hàng của tôi', icon: Package },
  { to: '/account/profile#password', label: 'Đổi mật khẩu', icon: KeyRound, hash: true },
];

export default function AccountLayout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  if (!user) return null;

  return (
    <div className="container-shop py-8 lg:py-12">
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="card overflow-hidden">
            <div className="flex items-center gap-3.5 bg-brand-gradient p-5">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white font-display text-xl font-semibold text-primary shadow-soft">
                {initials(user.fullName)}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{user.fullName}</p>
                <p className="truncate text-xs text-primary/80">Thành viên từ {formatDate(user.createdAt)}</p>
              </div>
            </div>
            <nav className="scrollbar-thin flex gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible" aria-label="Tài khoản">
              {LINKS.map(({ to, label, icon: Icon, end, hash }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      'flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition',
                      isActive && !hash ? 'bg-mint text-primary' : 'text-ink hover:bg-cream',
                    )
                  }
                >
                  <Icon size={18} /> {label}
                </NavLink>
              ))}
              <button
                onClick={() => setConfirm(true)}
                className="flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap text-danger transition hover:bg-danger-soft"
              >
                <LogOut size={18} /> Đăng xuất
              </button>
            </nav>
          </div>
        </aside>
        <section className="min-w-0">
          <Outlet />
        </section>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Đăng xuất khỏi tài khoản?"
        message="Giỏ hàng của bạn vẫn được lưu cho lần đăng nhập tiếp theo."
        confirmLabel="Đăng xuất"
        onConfirm={() => {
          logout();
          toast.success('Đã đăng xuất');
          navigate('/');
        }}
      />
    </div>
  );
}
