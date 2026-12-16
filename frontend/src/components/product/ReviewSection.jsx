import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { BadgeCheck, MessageSquareText, PencilLine, ShieldAlert, Trash2 } from 'lucide-react';
import { reviewService } from '@/services/reviewService';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn, formatDate, initials } from '@/utils/format';
import { RatingStars } from '@/components/ui/RatingStars';
import Button from '@/components/ui/Button';
import Badge, { StatusBadge } from '@/components/ui/Badge';
import Pagination from '@/components/ui/Pagination';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState, Skeleton } from '@/components/ui/States';
import ReviewFormModal from './ReviewFormModal';

export default function ReviewSection({ product }) {
  const { user, isCustomer, isAdmin } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [rating, setRating] = useState();
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const list = useAsync(() => reviewService.productReviews(product._id, { rating, page }), [product._id, rating, page]);
  const ctx = useAsync(() => reviewService.myContext(product._id), [product._id, user?._id]);
  const summary = list.data?.summary;

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await reviewService.remove(deleting);
      toast.success('Đã xóa đánh giá của bạn');
      setDeleting(null);
    } catch (e) {
      toast.error('Không thể xóa đánh giá', e.message);
    } finally {
      setBusy(false);
    }
  };

  const eligible = ctx.data?.eligible ?? [];
  const mine = ctx.data?.mine ?? [];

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
            {summary ? (
              <>
                <div className="flex items-end gap-3">
                  <span className="font-display text-[52px] leading-none font-semibold text-ink tabular-nums">{summary.count ? summary.average.toFixed(1) : '–'}</span>
                  <div className="pb-1">
                    <RatingStars value={summary.average} size={16} />
                    <p className="mt-1 text-[13px] text-muted">{summary.count} đánh giá đã xác minh</p>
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
            {!user && (
              <>
                <p className="text-sm font-semibold text-ink">Bạn đã mua sản phẩm này?</p>
                <p className="mt-1 text-[13px] text-muted">Đăng nhập để chia sẻ trải nghiệm của bạn với cộng đồng ShoeStore.</p>
                <Link to={`/login?redirect=${encodeURIComponent(location.pathname)}`} className="btn btn-primary btn-sm mt-3">
                  Đăng nhập để đánh giá
                </Link>
              </>
            )}
            {isAdmin && <p className="text-[13px] text-muted">Quản trị viên không thể viết đánh giá. Quản lý đánh giá tại trang quản trị.</p>}
            {isCustomer && (
              <>
                {eligible.length > 0 ? (
                  <>
                    <p className="text-sm font-semibold text-ink">Chia sẻ cảm nhận của bạn</p>
                    <p className="mt-1 text-[13px] text-muted">
                      Bạn có {eligible.length} đơn hàng hoàn thành chưa đánh giá sản phẩm này.
                    </p>
                    <Button size="sm" className="mt-3" icon={<PencilLine size={15} />} onClick={() => setForm({})}>
                      Viết đánh giá
                    </Button>
                  </>
                ) : mine.length ? (
                  <p className="text-[13px] text-muted">Bạn đã đánh giá sản phẩm này cho tất cả đơn hàng hoàn thành. Cảm ơn bạn!</p>
                ) : ctx.data?.hasPurchased ? (
                  <p className="text-[13px] text-muted">Bạn có thể đánh giá sau khi đơn hàng chứa sản phẩm này được giao thành công.</p>
                ) : (
                  <p className="text-[13px] text-muted">Chỉ khách hàng đã mua sản phẩm trong đơn hàng hoàn thành mới có thể đánh giá.</p>
                )}
              </>
            )}
          </div>

          {mine.length > 0 && (
            <div className="card p-5">
              <p className="mb-3 text-sm font-semibold text-ink">Đánh giá của bạn</p>
              <ul className="space-y-4">
                {mine.map((r) => (
                  <li key={r._id} className="border-t border-line-soft pt-4 first:border-0 first:pt-0">
                    <div className="flex items-center justify-between gap-2">
                      <RatingStars value={r.rating} size={14} />
                      <StatusBadge type="review" value={r.status} size="sm" />
                    </div>
                    <p className="mt-2 line-clamp-3 text-[13px] text-ink">{r.comment}</p>
                    <p className="mt-1 text-xs text-muted">Đơn {r.orderCode}</p>
                    {r.status === 'HIDDEN' && (
                      <p className="mt-2 flex items-start gap-1.5 text-xs text-warning">
                        <ShieldAlert size={13} className="mt-0.5 shrink-0" /> Đánh giá đang bị ẩn do vi phạm tiêu chuẩn cộng đồng.
                      </p>
                    )}
                    <div className="mt-2.5 flex gap-2">
                      <Button size="sm" variant="outline" icon={<PencilLine size={14} />} onClick={() => setForm({ edit: r })}>
                        Sửa
                      </Button>
                      <Button size="sm" variant="danger-soft" icon={<Trash2 size={14} />} onClick={() => setDeleting(r._id)}>
                        Xóa
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        <div>
          {list.loading && !list.data ? (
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
                action={rating ? <Button variant="outline" size="sm" onClick={() => setRating(undefined)}>Xem tất cả đánh giá</Button> : undefined}
              />
            </div>
          ) : (
            <>
              {rating && (
                <div className="mb-4 flex items-center gap-2 text-sm text-muted">
                  Đang lọc: <Badge tone="mint">{rating} sao</Badge>
                  <button className="font-semibold text-primary hover:underline" onClick={() => setRating(undefined)}>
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
                          {r.verified && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                              <BadgeCheck size={14} /> Đã mua hàng
                            </span>
                          )}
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

      <ReviewFormModal
        open={!!form}
        onClose={() => setForm(null)}
        product={product}
        orders={eligible}
        review={form?.edit}
      />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        tone="danger"
        title="Xóa đánh giá?"
        message="Đánh giá sẽ bị gỡ khỏi trang sản phẩm. Bạn có thể viết lại đánh giá mới cho đơn hàng này sau."
        confirmLabel="Xóa đánh giá"
      />
    </section>
  );
}
