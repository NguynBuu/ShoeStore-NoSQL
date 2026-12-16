import { useState } from 'react';
import { Link } from 'react-router';
import { Clock, Mail, MapPin, Phone, RotateCcw } from 'lucide-react';
import { STORE } from '@/constants';
import { useAsync } from '@/hooks/useAsync';
import { categoryService } from '@/services/categoryService';
import { resetDemoData } from '@/services/db';
import { useToast } from '@/context/ToastContext';
import { ConfirmDialog } from '@/components/ui/Modal';
import Logo from './Logo';

export default function Footer() {
  const categories = useAsync(() => categoryService.listPublic(), []);
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  return (
    <footer className="mt-20 border-t border-line bg-white">
      <div className="bg-brand-gradient-soft">
        <div className="container-shop grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr] lg:gap-12">
          <div>
            <Logo sub="Step into your style" />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-muted">
              ShoeStore tuyển chọn những đôi giày chính hãng cho nam và nữ — tối giản, tinh tế và êm ái trên từng bước chân.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold tracking-[0.12em] text-ink uppercase">Mua sắm</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                { to: '/', label: 'Trang chủ' },
                { to: '/products', label: 'Tất cả sản phẩm' },
                { to: '/categories', label: 'Danh mục' },
                { to: '/cart', label: 'Giỏ hàng' },
                { to: '/account/orders', label: 'Đơn hàng của tôi' },
              ].map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-muted transition hover:text-primary">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold tracking-[0.12em] text-ink uppercase">Danh mục</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {categories.data?.map((c) => (
                <li key={c._id}>
                  <Link to={`/categories/${c._id}`} className="text-muted transition hover:text-primary">
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold tracking-[0.12em] text-ink uppercase">Liên hệ</h3>
            <ul className="mt-4 space-y-3 text-sm text-muted">
              <li className="flex gap-3">
                <MapPin size={17} className="mt-0.5 shrink-0 text-primary" /> {STORE.address}
              </li>
              <li className="flex gap-3">
                <Phone size={17} className="mt-0.5 shrink-0 text-primary" />
                <a href={`tel:${STORE.hotline.replace(/\s/g, '')}`} className="hover:text-primary">
                  Hotline {STORE.hotline}
                </a>
              </li>
              <li className="flex gap-3">
                <Mail size={17} className="mt-0.5 shrink-0 text-primary" />
                <a href={`mailto:${STORE.email}`} className="hover:text-primary">
                  {STORE.email}
                </a>
              </li>
              <li className="flex gap-3">
                <Clock size={17} className="mt-0.5 shrink-0 text-primary" /> {STORE.hours}
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div className="container-shop flex flex-col items-center justify-between gap-3 py-5 text-[13px] text-muted sm:flex-row">
        <p>© {new Date().getFullYear()} ShoeStore. Bảo lưu mọi quyền.</p>
        <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition hover:bg-cream hover:text-primary">
          <RotateCcw size={13} /> Khôi phục dữ liệu demo
        </button>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Khôi phục dữ liệu demo?"
        message="Toàn bộ thay đổi trong bản mẫu (đơn hàng, giỏ hàng, tồn kho, đánh giá, tài khoản mới) sẽ được đặt lại về dữ liệu ban đầu và bạn sẽ được đăng xuất."
        confirmLabel="Khôi phục"
        tone="danger"
        onConfirm={() => {
          resetDemoData();
          setConfirm(false);
          toast.success('Đã khôi phục dữ liệu demo');
        }}
      />
    </footer>
  );
}
