import { Clock3 } from 'lucide-react';
import { EmptyState } from '@/components/ui/States';
import { LinkButton } from '@/components/ui/Button';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import { useDocumentTitle } from '@/hooks/useAsync';

export default function PendingFeature({ title, admin = false, account = false }) {
  useDocumentTitle(title);
  return (
    <div className={admin || account ? '' : 'container-shop py-8 lg:py-10'}>
      {admin ? <AdminPageHeader title={title} /> : <h1 className="mb-6 font-display text-[34px] font-semibold sm:text-[38px]">{title}</h1>}
      <div className="card">
        <EmptyState icon={<Clock3 size={26} />} title="Chức năng đang được tích hợp" description="Chức năng này sẽ được kết nối với máy chủ trong giai đoạn tiếp theo." action={<LinkButton to={admin ? '/' : '/products'}>Tiếp tục xem sản phẩm</LinkButton>} />
      </div>
    </div>
  );
}
