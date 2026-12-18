import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { categoryService } from '@/services/categoryService';
import { cn, resolveImage, handleImageError } from '@/utils/format';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';

const BG = ['bg-mint', 'bg-beige', 'bg-blush', 'bg-sage', 'bg-[#f3e6dc]', 'bg-[#e3eee9]'];

export default function CategoriesPage() {
  useDocumentTitle('Danh mục');
  const { data, loading, error, reload } = useAsync((signal) => categoryService.listPublic(signal), []);
  return (
    <div className="container-shop py-8 lg:py-10">
      <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Danh mục' }]} />
      <div className="mt-4 mb-8">
        <h1 className="font-display text-[36px] font-semibold sm:text-[42px]">Danh mục sản phẩm</h1>
        <p className="mt-2 max-w-xl text-muted">Chọn phong cách bạn yêu thích — từ sneaker năng động đến giày cao gót thanh lịch.</p>
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : !loading && !data?.length ? (
        <EmptyState title="Chưa có danh mục sản phẩm" />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {loading && !data
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-card" />)
            : data?.map((c, i) => (
                <Link key={c._id} to={`/categories/${c._id}`} className={cn('group relative flex h-64 overflow-hidden rounded-card p-6 transition hover:-translate-y-1 hover:shadow-lift', BG[i % BG.length])}>
                  <div className="relative z-10 flex max-w-[55%] flex-col">
                    <h2 className="font-display text-[26px] font-semibold text-ink">{c.name}</h2>
                    <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-ink/70">{c.description}</p>
                    <span className="mt-auto inline-flex items-center gap-2 text-sm font-semibold text-primary">
                      {c.productCount} sản phẩm <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                  {c.cover && <img src={resolveImage(c.cover)} onError={handleImageError} alt="" className="absolute right-0 bottom-0 h-full w-[60%] object-cover mix-blend-multiply transition duration-500 group-hover:scale-105" />}
                </Link>
              ))}
        </div>
      )}
    </div>
  );
}
