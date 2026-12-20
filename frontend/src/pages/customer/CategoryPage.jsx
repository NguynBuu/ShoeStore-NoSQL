import { useParams } from 'react-router';
import { FolderX } from 'lucide-react';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { categoryService } from '@/services/categoryService';
import { resolveImage, handleImageError } from '@/utils/format';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import ProductCatalog from '@/components/product/ProductCatalog';

export default function CategoryPage() {
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useAsync((signal) => categoryService.getPublic(id, signal), [id]);
  useDocumentTitle(data?.name ?? 'Danh mục');

  if (error && ![400, 404].includes(error.status)) return <div className="container-shop py-16"><ErrorState message={error.message} onRetry={reload} /></div>;
  if (error)
    return (
      <div className="container-shop py-16">
        <EmptyState
          icon={<FolderX size={26} strokeWidth={1.6} />}
          title="Danh mục không khả dụng"
          description="Danh mục này không tồn tại hoặc đang tạm ngừng kinh doanh. Mời bạn khám phá các sản phẩm khác."
          action={<LinkButton to="/products">Xem tất cả sản phẩm</LinkButton>}
        />
      </div>
    );

  return (
    <div className="container-shop py-8 lg:py-10">
      <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Danh mục', to: '/categories' }, { label: data?.name ?? '…' }]} />
      <div className="relative mt-4 mb-8 overflow-hidden rounded-[22px] bg-brand-gradient">
        <div className="relative z-10 max-w-[600px] p-7 sm:p-10">
          {loading && !data ? (
            <>
              <Skeleton className="h-10 w-56 bg-white/60" />
              <Skeleton className="mt-4 h-4 w-80 bg-white/60" />
            </>
          ) : (
            <>
              <p className="eyebrow">Danh mục</p>
              <h1 className="mt-2 font-display text-[36px] leading-tight font-semibold sm:text-[42px]">{data?.name}</h1>
              <p className="mt-3 text-[15px] leading-relaxed text-ink/75">{data?.description}</p>
              <p className="mt-5 inline-flex rounded-full bg-white/70 px-4 py-1.5 text-sm font-semibold text-primary">{data?.productCount} sản phẩm đang bán</p>
            </>
          )}
        </div>
        {data?.cover && (
          <img src={resolveImage(data.cover)} onError={handleImageError} alt="" className="absolute top-0 right-0 hidden h-full w-[42%] object-cover mix-blend-multiply md:block" />
        )}
      </div>
      {data && <ProductCatalog categoryId={id} />}
    </div>
  );
}
