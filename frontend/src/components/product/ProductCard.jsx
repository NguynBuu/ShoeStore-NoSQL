import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import { cn, formatVND, resolveImage, handleImageError } from '@/utils/format';
import { RatingStars } from '@/components/ui/RatingStars';
import ColorSwatch from '@/components/ui/ColorSwatch';
import { EmptyState, ErrorState, ProductCardSkeleton } from '@/components/ui/States';

const NEW_DAYS = 45;

export default function ProductCard({ product: p }) {
  const url = `/products/${p._id}`;
  const isNew = Date.now() - new Date(p.createdAt).getTime() < NEW_DAYS * 86_400_000;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-card border border-line bg-white transition duration-300 hover:-translate-y-1 hover:border-[#d9d1c6] hover:shadow-lift">
      <Link to={url} tabIndex={-1} aria-hidden className="relative block aspect-square overflow-hidden bg-cream">
        <img
          src={resolveImage(p.image)} onError={handleImageError}
          alt=""
          loading="lazy"
          className={cn('h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.05]', !p.inStock && 'opacity-60 grayscale-[35%]')}
        />
        <div className="absolute top-3 left-3 flex flex-col items-start gap-1.5">
          {isNew && p.inStock && <span className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-primary backdrop-blur">Mới về</span>}
          {!p.inStock && <span className="rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-semibold text-white">Hết hàng</span>}
          {p.inStock && p.lowStock && <span className="rounded-full bg-blush px-2.5 py-1 text-[11px] font-semibold text-[#8a4238]">Sắp hết hàng</span>}
        </div>
        <span className="absolute right-3 bottom-3 hidden translate-y-2 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-primary opacity-0 shadow-soft transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 md:inline-flex">
          Xem nhanh <ArrowUpRight size={14} />
        </span>
      </Link>
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-semibold tracking-[0.14em] text-muted uppercase sm:text-xs">{p.brand}</span>
          <span className="flex shrink-0 -space-x-1">
            {p.colors.slice(0, 3).map((c) => (
              <ColorSwatch key={c} color={c} size={12} className="ring-2 ring-white" />
            ))}
          </span>
        </div>
        <h3 className="mt-1 line-clamp-2 min-h-[2.6em] text-[15px] leading-snug font-semibold text-ink sm:text-base">
          <Link to={url} className="transition hover:text-primary focus-visible:underline">
            {p.name}
          </Link>
        </h3>
        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
          <RatingStars value={p.rating} size={12} />
          <span className="tabular-nums">{p.reviewCount ? `${p.rating.toFixed(1)} (${p.reviewCount})` : 'Chưa có đánh giá'}</span>
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div>
            <p className="text-base font-bold text-primary tabular-nums sm:text-[17px]">{formatVND(p.price)}</p>
            <p className={cn('mt-0.5 flex items-center gap-1.5 text-xs', p.inStock ? (p.lowStock ? 'text-warning' : 'text-success') : 'text-danger')}>
              <span className={cn('h-1.5 w-1.5 rounded-full', p.inStock ? (p.lowStock ? 'bg-[#d08a1f]' : 'bg-success') : 'bg-danger')} />
              {p.inStock ? (p.lowStock ? `Chỉ còn ${p.totalStock} đôi` : 'Còn hàng') : 'Tạm hết hàng'}
            </p>
          </div>
          <Link
            to={url}
            aria-label={`Xem chi tiết ${p.name}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-ink transition hover:border-primary hover:bg-primary hover:text-white sm:h-auto sm:w-auto sm:px-3 sm:py-1.5 sm:text-xs sm:font-semibold"
          >
            <span className="hidden sm:inline">Xem chi tiết</span>
            <ArrowUpRight size={15} className="sm:hidden" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({
  products,
  loading,
  error,
  onRetry,
  columns = 4,
  skeletons = 8,
}) {
  if (error) return <ErrorState message={error.message} onRetry={onRetry} />;
  if (!loading && products?.length === 0) return <EmptyState title="Chưa có sản phẩm" compact />;
  const grid = columns === 4 ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4' : 'grid-cols-2 lg:grid-cols-3';
  return (
    <div className={cn('grid gap-3 sm:gap-5 lg:gap-6', grid)}>
      {loading || !products
        ? Array.from({ length: skeletons }).map((_, i) => <ProductCardSkeleton key={i} />)
        : products.map((p, i) => (
            <div key={p._id} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <ProductCard product={p} />
            </div>
          ))}
    </div>
  );
}
