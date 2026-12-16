import { Navigate, Outlet, useLocation } from 'react-router';
import { ShieldX } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';

function Forbidden({ message }) {
  return (
    <div className="container-shop py-20">
      <EmptyState
        icon={<ShieldX size={26} strokeWidth={1.6} className="text-danger" />}
        title="Không có quyền truy cập"
        description={message}
        action={<LinkButton to="/">Về trang chủ</LinkButton>}
      />
    </div>
  );
}

/** Prototype-only route guard; real authorization is enforced by the Spring Boot API. */
export function RequireCustomer() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (user.role !== 'CUSTOMER') return <Forbidden message="Trang này chỉ dành cho tài khoản khách hàng. Vui lòng sử dụng trang quản trị." />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  if (user.role !== 'ADMIN') return <Forbidden message="Khu vực quản trị chỉ dành cho quản trị viên của ShoeStore." />;
  return <Outlet />;
}
