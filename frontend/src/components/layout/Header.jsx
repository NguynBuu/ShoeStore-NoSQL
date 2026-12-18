import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { ChevronDown, LayoutDashboard, LogIn, LogOut, Menu, Package, Search, ShoppingBag, User, UserPlus, X } from 'lucide-react';
import { STORE } from '@/constants';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { useAsync, useClickOutside, useDebounce } from '@/hooks/useAsync';
import { categoryService } from '@/services/categoryService';
import { productService } from '@/services/productService';
import { cn, formatVND, initials, resolveImage, handleImageError } from '@/utils/format';
import Logo from './Logo';

const navLink = ({ isActive }) =>
  cn(
    'relative py-2 text-[15px] font-medium transition after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:origin-left after:rounded-full after:bg-primary after:transition-transform',
    isActive ? 'text-primary after:scale-x-100' : 'text-ink after:scale-x-0 hover:text-primary hover:after:scale-x-100',
  );

function SearchPanel({ onClose }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const debounced = useDebounce(q.trim(), 250);
  const results = useAsync((signal) => (debounced ? productService.list({ q: debounced, size: 4 }, signal) : Promise.resolve(null)), [debounced]);
  const submit = (e) => {
    e.preventDefault();
    navigate(q.trim() ? `/products?q=${encodeURIComponent(q.trim())}` : '/products');
    onClose();
  };
  return (
    <div className="absolute inset-x-0 top-full animate-fade-in border-b border-line bg-white shadow-soft">
      <div className="container-shop py-5">
        <form onSubmit={submit} className="relative">
          <Search size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên giày, thương hiệu hoặc danh mục…"
            aria-label="Tìm kiếm sản phẩm"
            className="input h-14 rounded-full pr-28 pl-12 text-base"
          />
          <button type="submit" className="btn btn-primary btn-sm absolute top-1/2 right-2 -translate-y-1/2">
            Tìm kiếm
          </button>
        </form>
        {debounced && (
          <div className="mt-4">
            {results.loading ? (
              <p className="text-sm text-muted">Đang tìm…</p>
            ) : results.error ? (
              <p role="alert" className="text-sm text-danger">{results.error.message} <button onClick={results.reload} className="font-semibold underline">Thử lại</button></p>
            ) : results.data && results.data.totalElements > 0 ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {results.data.content.map((p) => (
                    <Link key={p._id} to={`/products/${p._id}`} onClick={onClose} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-cream">
                      <img src={resolveImage(p.image)} onError={handleImageError} alt="" className="h-14 w-14 rounded-lg bg-cream object-cover" />
                      <span className="min-w-0">
                        <span className="line-clamp-1 text-sm font-semibold text-ink">{p.name}</span>
                        <span className="text-[13px] text-primary">{formatVND(p.price)}</span>
                      </span>
                    </Link>
                  ))}
                </div>
                <button onClick={submit} className="mt-3 text-sm font-semibold text-primary hover:underline">
                  Xem tất cả {results.data.totalElements} kết quả cho “{debounced}”
                </button>
              </>
            ) : (
              <p className="text-sm text-muted">Không tìm thấy sản phẩm phù hợp với “{debounced}”.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Header() {
  const { user, isAdmin, logout, loading, sessionError, retrySession } = useAuth();
  const count = useCart().data?.totalQuantity;
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const categories = useAsync((signal) => categoryService.listPublic(signal), []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const catRef = useClickOutside(() => setCatOpen(false), catOpen);
  const accountRef = useClickOutside(() => setAccountOpen(false), accountOpen);
  const searchRef = useClickOutside(() => setSearchOpen(false), searchOpen);

  useEffect(() => {
    setSearchOpen(false);
    setCatOpen(false);
    setAccountOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const doLogout = () => {
    logout();
    toast.success('Đã đăng xuất', 'Hẹn gặp lại bạn tại ShoeStore.');
    navigate('/');
  };

  const accountLinks = user
    ? isAdmin
      ? [{ to: '/admin', label: 'Trang quản trị', icon: LayoutDashboard }]
      : [
          { to: '/account/profile', label: 'Tài khoản của tôi', icon: User },
          { to: '/account/orders', label: 'Đơn hàng của tôi', icon: Package },
        ]
    : [
        { to: '/login', label: 'Đăng nhập', icon: LogIn },
        { to: '/register', label: 'Đăng ký', icon: UserPlus },
      ];

  return (
    <>
      <div className="bg-brand-gradient">
        <p className="container-shop flex h-8 items-center justify-center text-center text-[12.5px] font-medium tracking-wide text-primary">{STORE.slogan}</p>
      </div>
      <header className="sticky top-0 z-50 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="container-shop flex h-[64px] items-center gap-4 lg:h-[76px]" ref={searchRef}>
          <button className="-ml-2 rounded-full p-2 text-ink hover:bg-cream lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Mở menu">
            <Menu size={22} />
          </button>
          <Logo />

          <nav className="ml-10 hidden items-center gap-8 lg:flex" aria-label="Điều hướng chính">
            <NavLink to="/" end className={navLink}>
              Trang chủ
            </NavLink>
            <NavLink to="/products" className={navLink}>
              Sản phẩm
            </NavLink>
            <div className="relative" ref={catRef}>
              <button
                type="button"
                onClick={() => setCatOpen((o) => !o)}
                aria-expanded={catOpen}
                aria-haspopup="true"
                className={cn(
                  'flex items-center gap-1 py-2 text-[15px] font-medium transition hover:text-primary',
                  location.pathname.startsWith('/categories') ? 'text-primary' : 'text-ink',
                )}
              >
                Danh mục <ChevronDown size={15} className={cn('transition-transform', catOpen && 'rotate-180')} />
              </button>
              {catOpen && (
                <div className="absolute top-full left-1/2 mt-3 w-[520px] -translate-x-1/2 animate-scale-in rounded-[18px] border border-line bg-white p-3 shadow-lift">
                  {categories.loading && <p className="p-2 text-sm text-muted">Đang tải danh mục…</p>}
                  {categories.error && <p role="alert" className="p-2 text-sm text-danger">{categories.error.message} <button onClick={categories.reload} className="underline">Thử lại</button></p>}
                  <div className="grid grid-cols-2 gap-1">
                    {categories.data?.map((c) => (
                      <Link key={c._id} to={`/categories/${c._id}`} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-cream">
                        {c.cover && <img src={resolveImage(c.cover)} onError={handleImageError} alt="" className="h-12 w-12 rounded-lg bg-cream object-cover" />}
                        <span>
                          <span className="block text-sm font-semibold text-ink">{c.name}</span>
                          <span className="text-xs text-muted">{c.productCount} sản phẩm</span>
                        </span>
                      </Link>
                    ))}
                  </div>
                  <Link to="/categories" className="mt-2 block rounded-xl bg-brand-gradient-soft px-4 py-2.5 text-center text-sm font-semibold text-primary hover:bg-mint">
                    Xem tất cả danh mục
                  </Link>
                </div>
              )}
            </div>
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={() => setSearchOpen((o) => !o)}
              className={cn('rounded-full p-2.5 transition hover:bg-cream', searchOpen ? 'bg-cream text-primary' : 'text-ink')}
              aria-label={searchOpen ? 'Đóng tìm kiếm' : 'Tìm kiếm'}
              aria-expanded={searchOpen}
            >
              {searchOpen ? <X size={20} /> : <Search size={20} />}
            </button>

            <div className="relative" ref={accountRef}>
              <button
                onClick={() => setAccountOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full p-2.5 text-ink transition hover:bg-cream"
                aria-label="Tài khoản"
                aria-expanded={accountOpen}
                aria-haspopup="menu"
              >
                {user ? (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">{initials(user.fullName)}</span>
                ) : (
                  <User size={20} />
                )}
              </button>
              {accountOpen && (
                <div role="menu" className="absolute top-full right-0 mt-2 w-64 animate-scale-in overflow-hidden rounded-[16px] border border-line bg-white shadow-lift">
                  {user ? (
                    <div className="border-b border-line-soft bg-brand-gradient-soft px-4 py-3.5">
                      <p className="truncate text-sm font-semibold text-ink">{user.fullName}</p>
                      <p className="truncate text-xs text-muted">{user.email}</p>
                    </div>
                  ) : (
                    <div className="border-b border-line-soft px-4 py-3.5">
                      <p className="text-sm font-semibold text-ink">Chào mừng bạn!</p>
                      <p className="text-xs text-muted">Đăng nhập để theo dõi đơn hàng của bạn.</p>
                    </div>
                  )}
                  {loading && <p className="px-4 py-2 text-xs text-muted">Đang xác minh phiên đăng nhập…</p>}
                  {sessionError && <p role="alert" className="px-4 py-2 text-xs text-danger">{sessionError.message} <button onClick={retrySession} className="underline">Thử lại</button></p>}
                  <div className="p-1.5">
                    {accountLinks.map(({ to, label, icon: Icon }) => (
                      <Link key={to} to={to} role="menuitem" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink transition hover:bg-cream">
                        <Icon size={17} className="text-muted" /> {label}
                      </Link>
                    ))}
                    {user && (
                      <button role="menuitem" onClick={doLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-danger transition hover:bg-danger-soft">
                        <LogOut size={17} /> Đăng xuất
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link to="/cart" className="relative rounded-full p-2.5 text-ink transition hover:bg-cream" aria-label={count != null ? `Giỏ hàng, ${count} sản phẩm` : 'Giỏ hàng'}>
              <ShoppingBag size={20} />
              {!!count && <span className="absolute top-0.5 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white tabular-nums">{count > 99 ? '99+' : count}</span>}

            </Link>

            {!user && (
              <div className="ml-2 hidden items-center gap-2 xl:flex">
                <Link to="/login" className="btn btn-ghost btn-sm">
                  Đăng nhập
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Đăng ký
                </Link>
              </div>
            )}
          </div>
          {searchOpen && <SearchPanel onClose={() => setSearchOpen(false)} />}
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-[#1f2a26]/40" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 flex w-[86%] max-w-[340px] animate-slide-left flex-col bg-canvas shadow-lift" aria-label="Menu di động">
            <div className="flex h-16 items-center justify-between border-b border-line px-5">
              <Logo />
              <button onClick={() => setMobileOpen(false)} className="rounded-full p-2 hover:bg-cream" aria-label="Đóng menu">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">
              {user && (
                <div className="mb-5 flex items-center gap-3 rounded-card bg-brand-gradient-soft p-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{initials(user.fullName)}</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{user.fullName}</p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                  </div>
                </div>
              )}
              <nav className="space-y-1">
                {[
                  { to: '/', label: 'Trang chủ' },
                  { to: '/products', label: 'Sản phẩm' },
                  { to: '/categories', label: 'Danh mục' },
                  { to: '/cart', label: count != null ? `Giỏ hàng (${count})` : 'Giỏ hàng' },
                ].map((l) => (
                  <NavLink key={l.to} to={l.to} end={l.to === '/'} className={({ isActive }) => cn('block rounded-xl px-3 py-2.5 text-[15px] font-medium', isActive ? 'bg-mint text-primary' : 'text-ink hover:bg-cream')}>
                    {l.label}
                  </NavLink>
                ))}
              </nav>
              <p className="mt-6 mb-2 px-3 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Danh mục</p>
              <div className="grid grid-cols-2 gap-2">
                {categories.data?.map((c) => (
                  <Link key={c._id} to={`/categories/${c._id}`} className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink">
                    {c.name}
                  </Link>
                ))}
              </div>
              <p className="mt-6 mb-2 px-3 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Tài khoản</p>
              <div className="space-y-1">
                {accountLinks.map(({ to, label, icon: Icon }) => (
                  <Link key={to} to={to} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-ink hover:bg-cream">
                    <Icon size={18} className="text-muted" /> {label}
                  </Link>
                ))}
                {user && (
                  <button onClick={doLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-danger hover:bg-danger-soft">
                    <LogOut size={18} /> Đăng xuất
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
