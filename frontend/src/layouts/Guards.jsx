import { Navigate, Outlet, useLocation } from 'react-router';
import { ShieldX } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States';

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

function RequireRole({ role, message }) {
  const { user, loading, sessionError, retrySession, logout } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader label="Đang xác minh phiên đăng nhập…" />;
  if (sessionError) return (
    <div className="container-shop py-10 text-center">
      <ErrorState message={sessionError.message} onRetry={retrySession} />
      <LinkButton to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} variant="outline" onClick={logout}>Đăng nhập lại</LinkButton>
    </div>
  );
  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (user.role !== role) return <Forbidden message={message} />;
  return <Outlet />;
}

export function RequireCustomer() {
  return <RequireRole role="CUSTOMER" message="Trang này chỉ dành cho tài khoản khách hàng. Vui lòng sử dụng trang quản trị." />;
}

export function RequireAdmin() {
  return <RequireRole role="ADMIN" message="Khu vực quản trị chỉ dành cho quản trị viên của ShoeStore." />;
}
