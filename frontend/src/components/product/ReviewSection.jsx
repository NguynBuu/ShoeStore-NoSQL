import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { MessageSquareText } from 'lucide-react';
import { reviewService } from '@/services/reviewService';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { cn, formatDate, initials } from '@/utils/format';
import { RatingStars } from '@/components/ui/RatingStars';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Pagination from '@/components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';

export default function ReviewSection({ product }) {
  const { user } = useAuth();
  const location = useLocation();
  const [rating, setRating] = useState();
  const [page, setPage] = useState(1);
  const list = useAsync((signal) => reviewService.productReviews(product._id, { rating, page }, signal), [product._id, rating, page, user?._id]);
  const summary = list.data?.summary;

  return (
    <section id="reviews" className="scroll-mt-28">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Đánh giá</p>
          <h2 className="mt-1 font-display text-[28px] font-semibold sm:text-[32px]">Khách hàng nói gì</h2>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          <div className="card p-6">
            {list.error ? <ErrorState message={list.error.message} onRetry={list.reload} /> : summary ? (
              <>
                <div className="flex items-end gap-3">
                  <span className="font-display text-[52px] leading-none font-semibold text-ink tabular-nums">{summary.count ? summary.average.toFixed(1) : '–'}</span>
                  <div className="pb-1">
                    <RatingStars value={summary.average} size={16} />
                    <p className="mt-1 text-[13px] text-muted">{summary.count} đánh giá công khai</p>
                  </div>
                </div>
                <ul className="mt-5 space-y-2">
                  {[5, 4, 3, 2, 1].map((s) => {
                    const count = summary.distribution[s];
                    const pct = summary.count ? (count / summary.count) * 100 : 0;
                    const on = rating === s;
                    return (
                      <li key={s}>
                        <button
                          type="button"
                          onClick={() => {
                            setRating(on ? undefined : s);
                            setPage(1);
                          }}
                          aria-pressed={on}
                          className={cn('flex w-full items-center gap-3 rounded-lg px-1.5 py-1 text-[13px] transition hover:bg-cream', on && 'bg-mint/50')}
                        >
                          <span className="w-9 text-left font-semibold text-ink">{s} sao</span>
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-cream">
                            <span className="block h-full rounded-full bg-[#e3a43a]" style={{ width: `${pct}%` }} />
                          </span>
                          <span className="w-6 text-right text-muted tabular-nums">{count}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <div className="space-y-3">
                <Skeleton className="h-12 w-28" />
                <Skeleton className="h-24 w-full" />
              </div>
            )}
          </div>

          <div className="card bg-brand-gradient-soft p-5">
            <p className="text-sm font-semibold text-ink">Đánh giá sản phẩm</p>
            <p className="mt-1 text-[13px] text-muted">Tạo, chỉnh sửa và xóa đánh giá sẽ được kết nối ở giai đoạn tiếp theo.</p>
            {!user && <Link to={ '/login?redirect=' + encodeURIComponent(location.pathname) } className="btn btn-outline btn-sm mt-3">Đăng nhập</Link>}
          </div>
        </aside>

        <div>
          {list.error ? (
            <div className="card"><ErrorState message={list.error.message} onRetry={list.reload} /></div>
          ) : list.loading ? (
            <div className="space-y-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-32 w-full rounded-card" />
              ))}
            </div>
          ) : list.data && list.data.page.totalElements === 0 ? (
            <div className="card">
              <EmptyState
                icon={<MessageSquareText size={26} strokeWidth={1.6} />}
                title={rating ? `Chưa có đánh giá ${rating} sao` : 'Chưa có đánh giá nào'}
                description={rating ? 'Thử chọn mức sao khác để xem thêm đánh giá.' : 'Hãy là người đầu tiên chia sẻ cảm nhận về sản phẩm này.'}
                action={rating ? <Button variant="outline" size="sm" onClick={() => { setRating(undefined); setPage(1); }}>Xem tất cả đánh giá</Button> : undefined}
              />
            </div>
          ) : (
            <>
              {rating && (
                <div className="mb-4 flex items-center gap-2 text-sm text-muted">
                  Đang lọc: <Badge tone="mint">{rating} sao</Badge>
                  <button className="font-semibold text-primary hover:underline" onClick={() => { setRating(undefined); setPage(1); }}>
                    Bỏ lọc
                  </button>
                </div>
              )}
              <ul className={cn('space-y-4 transition-opacity', list.loading && 'opacity-60')}>
                {list.data?.page.content.map((r) => (
                  <li key={r._id} className="card animate-fade-in p-5 sm:p-6">
                    <div className="flex items-start gap-3.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-beige text-sm font-bold text-[#74532f]">{initials(r.userName)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="font-semibold text-ink">{r.userName}</span>
                          {r.isMine && <Badge tone="mint" size="sm">Của bạn</Badge>}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <RatingStars value={r.rating} size={13} />
                          <span>{formatDate(r.createdAt)}</span>
                          {r.updatedAt !== r.createdAt && <span>· đã chỉnh sửa</span>}
                        </div>
                        <p className="mt-3 text-[15px] leading-relaxed text-ink">{r.comment}</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {list.data && (
                <Pagination
                  className="mt-6"
                  page={list.data.page.page}
                  totalPages={list.data.page.totalPages}
                  totalElements={list.data.page.totalElements}
                  size={list.data.page.size}
                  unit="đánh giá"
                  onChange={setPage}
                />
              )}
            </>
          )}
        </div>
      </div>

    </section>
  );
}
