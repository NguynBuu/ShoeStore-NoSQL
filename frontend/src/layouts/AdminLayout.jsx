import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Boxes, FolderTree, Home, LayoutDashboard, LogOut, Menu, MessageSquareText, Package, ShoppingCart, Users, Warehouse, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn, initials } from '@/utils/format';
import Logo from '@/components/layout/Logo';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ScrollToTop } from './CustomerLayout';

const NAV = [
  { to: '/admin', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/admin/categories', label: 'Quản lý danh mục', icon: FolderTree },
  { to: '/admin/products', label: 'Quản lý sản phẩm', icon: Package },
  { to: '/admin/inventory', label: 'Quản lý tồn kho', icon: Warehouse },
  { to: '/admin/orders', label: 'Quản lý đơn hàng', icon: ShoppingCart },
  { to: '/admin/users', label: 'Quản lý khách hàng', icon: Users },
  { to: '/admin/reviews', label: 'Quản lý đánh giá', icon: MessageSquareText },
];

function SidebarContent({ onLogout }) {
  const { user } = useAuth();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[76px] shrink-0 items-center gap-2 px-6">
        <Logo to="/admin" sub="Quản trị cửa hàng" />
      </div>
      {user && (
        <div className="mx-4 flex items-center gap-3 rounded-card bg-brand-gradient p-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-primary shadow-soft">{initials(user.fullName)}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{user.fullName}</p>
            <p className="flex items-center gap-1.5 text-xs text-primary/80">
              <span className="h-1.5 w-1.5 rounded-full bg-success" /> Quản trị viên
            </p>
          </div>
        </div>
      )}
      <nav className="scrollbar-thin mt-6 flex-1 space-y-1 overflow-y-auto px-4" aria-label="Quản trị">
        <p className="px-3 pb-2 text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Quản lý</p>
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                isActive ? 'bg-primary text-white shadow-[0_8px_18px_-12px_rgba(36,60,54,0.8)]' : 'text-ink hover:bg-cream',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={18} className={isActive ? 'text-white' : 'text-muted group-hover:text-primary'} />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-1 border-t border-line p-4">
        <NavLink to="/" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink transition hover:bg-cream">
          <Home size={18} className="text-muted" /> Về trang chủ
        </NavLink>
        <button onClick={onLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-danger transition hover:bg-danger-soft">
          <LogOut size={18} /> Đăng xuất
        </button>
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
  }, [open]);

  const askLogout = () => setConfirm(true);

  return (
    <div className="min-h-screen bg-[#f7f4ef]">
      <ScrollToTop />
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[280px] border-r border-line bg-white lg:block">
        <SidebarContent onLogout={askLogout} />
      </aside>

      <div className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-full p-2 hover:bg-cream" aria-label="Mở menu quản trị">
          <Menu size={22} />
        </button>
        <Logo to="/admin" />
        <span className="ml-auto rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-primary">Admin</span>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-[#1f2a26]/40" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[86%] animate-slide-left bg-white shadow-lift">
            <button onClick={() => setOpen(false)} className="absolute top-5 right-3 z-10 rounded-full p-2 hover:bg-cream" aria-label="Đóng menu">
              <X size={20} />
            </button>
            <SidebarContent onLogout={askLogout} />
          </aside>
        </div>
      )}

      <main className="lg:pl-[280px]">
        <div key={location.pathname} className="mx-auto max-w-[1400px] animate-fade-in p-4 sm:p-6 lg:p-8">
          <Outlet />
        </div>
      </main>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Đăng xuất khỏi trang quản trị?"
        confirmLabel="Đăng xuất"
        onConfirm={() => {
          logout();
          toast.success('Đã đăng xuất');
          navigate('/login');
        }}
      />
    </div>
  );
}

export function AdminPageHeader({
  title,
  description,
  actions,
  icon: Icon = Boxes,
}) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-[18px] border border-line bg-brand-gradient-soft p-5 sm:p-6">
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-primary shadow-soft sm:flex">
            <Icon size={22} />
          </span>
          <div>
            <h1 className="text-[24px] font-bold tracking-tight text-ink sm:text-[28px]">{title}</h1>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}
