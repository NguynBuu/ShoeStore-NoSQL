import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ArrowLeft, Banknote, CircleAlert, MapPin, PencilLine, Star, StickyNote, Trash2, UserRound, XCircle } from 'lucide-react';
import { CUSTOMER_CANCEL_REASONS } from '@/constants';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { orderService } from '@/services/orderService';
import { reviewService } from '@/services/reviewService';
import { useToast } from '@/context/ToastContext';
import { formatDateTime, formatVND, resolveImage, handleImageError } from '@/utils/format';
import Button, { LinkButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { RatingStars } from '@/components/ui/RatingStars';
import ColorSwatch from '@/components/ui/ColorSwatch';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States';
import OrderTimeline from '@/components/order/OrderTimeline';
import ReviewFormModal from '@/components/product/ReviewFormModal';
import PaymentInfo from '@/components/order/PaymentInfo';
import { awaitingPayment, canAdvanceOrder, isStripe, paymentStatus, readStripeResume, saveStripeResume, stripeCheckoutUrl } from '@/utils/payment';
import { useAuth } from '@/context/AuthContext';

export default function OrderDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const toast = useToast();
  const { user } = useAuth();
  const resumeLock = useRef(false);
  const { data, loading, error, reload } = useAsync((signal) => orderService.getMine(id, signal), [id]);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(null);
  const [deletingReview, setDeletingReview] = useState(null);
  useDocumentTitle(data ? `Đơn hàng ${data.order.orderCode}` : 'Chi tiết đơn hàng');

  useEffect(() => {
    const restore = (event) => { if (event.persisted) window.location.reload(); };
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, []);

  useEffect(() => {
    if (data && location.hash === '#review') document.getElementById('order-items')?.scrollIntoView({ behavior: 'smooth' });
  }, [data, location.hash]);
  useEffect(() => {
    if (data && isStripe(data.order) && !awaitingPayment(data.order)) saveStripeResume(user._id, id, null);
  }, [data, user._id, id]);

  if (loading && !data) return <PageLoader />;
  if (error && ![400, 404].includes(error.status)) return <ErrorState message={error.message} onRetry={reload} />;
  if (error || !data)
    return (
      <div className="card">
        <EmptyState title="Không tìm thấy đơn hàng" description="Đơn hàng không tồn tại hoặc không thuộc tài khoản của bạn." action={<LinkButton to="/account/orders">Quay lại danh sách</LinkButton>} />
      </div>
    );

  const { order: o, reviews } = data;
  const a = o.shippingAddress;
  const seen = new Set();
  const resumePayload = awaitingPayment(o) ? readStripeResume(user._id, id) : null;
  const resumePayment = async () => {
    if (!resumePayload || resumeLock.current || busy) return;
    resumeLock.current = true;
    setBusy(true);
    let redirecting = false;
    try {
      const result = await orderService.checkout(resumePayload);
      if (result._id !== id) throw new Error('Mã đơn hàng không khớp.');
      const url = stripeCheckoutUrl(result);
      if (url) {
        window.location.assign(url);
        redirecting = true;
      }
      else toast.warning('Vui lòng kiểm tra trạng thái thanh toán mới nhất');
    } catch (e) {
      toast.error('Không thể tiếp tục thanh toán', e.message);
    } finally {
      if (!redirecting) {
        resumeLock.current = false;
        setBusy(false);
        reload();
      }
    }
  };

  const confirmReceived = async () => {
    setBusy(true);
    try {
      await orderService.confirmReceived(o._id);
      toast.success('Đã xác nhận nhận hàng', 'Bạn có thể đánh giá sản phẩm đã nhận.');
    } catch (e) {
      toast.error('Không thể xác nhận nhận hàng', e.message);
    } finally {
      setReceiveOpen(false);
      reload();
      setBusy(false);
    }
  };

  const cancel = async (reason) => {
    setBusy(true);
    try {
      await orderService.cancelMine(o._id, reason ?? '');
      toast.success('Đã hủy đơn hàng', 'Sản phẩm đã được hoàn lại kho.');
      setCancelOpen(false);
    } catch (e) {
      toast.error('Không thể hủy đơn hàng', e.message);
    } finally {
      setCancelOpen(false);
      reload();
      setBusy(false);
    }
  };

  const editReview = async (item, reviewId) => {
    if (busy) return;
    setBusy(true);
    try {
      const context = await reviewService.myContext(item.productId);
      const existing = context.mine.find((review) => review._id === reviewId);
      if (!existing) { reload(); toast.warning('Đánh giá không còn khả dụng'); return; }
      setReviewing({ productId: item.productId, name: item.productName, image: item.image, review: existing });
    } catch (error) { toast.error('Không thể tải đánh giá', error.message); }
    finally { setBusy(false); }
  };
  const deleteReview = async () => {
    if (!deletingReview || busy) return;
    setBusy(true);
    try { await reviewService.remove(deletingReview); setDeletingReview(null); toast.success('Đã xóa đánh giá'); }
    catch (error) { toast.error('Không thể xóa đánh giá', error.message); }
    finally { setBusy(false); reload(); }
  };

  return (
    <div className="space-y-6">
      <Link to="/account/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft size={16} /> Đơn hàng của tôi
      </Link>

      <div className="card p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted">Mã đơn hàng</p>
            <h1 className="mt-0.5 font-mono text-[26px] font-bold tracking-wide text-ink">{o.orderCode}</h1>
            <p className="mt-1 text-sm text-muted">Đặt lúc {formatDateTime(o.createdAt)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge type="order" value={o.status} />
            {o.status === 'SHIPPING' && canAdvanceOrder(o) && (
              <Button size="sm" onClick={() => setReceiveOpen(true)} disabled={busy}>Đã nhận được hàng</Button>
            )}
            {o.status === 'PENDING' && (
              <Button size="sm" variant="danger-soft" icon={<XCircle size={15} />} onClick={() => setCancelOpen(true)} disabled={busy}>
                Hủy đơn hàng
              </Button>
            )}
          </div>
        </div>
        <div className="mt-8">
          <OrderTimeline order={o} />
        </div>
        {o.status === 'CANCELLED' && (
          <div className="mt-6 flex items-start gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            <CircleAlert size={18} className="mt-0.5 shrink-0" />
            <span>
              <span className="font-semibold">Đơn hàng đã hủy lúc {formatDateTime(o.cancelledAt)}.</span> Lý do: {o.cancelReason}
            </span>
          </div>
        )}
      </div>

      <div id="order-items" className="card scroll-mt-28 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line-soft px-6 py-4">
          <h2 className="font-semibold">Sản phẩm đã đặt</h2>
          {o.status === 'COMPLETED' && <span className="text-xs text-muted">Bạn có thể đánh giá các sản phẩm đã nhận</span>}
        </div>
        <ul className="divide-y divide-line-soft">
          {o.items.map((it) => {
            const review = reviews[it.productId];
            const first = !seen.has(it.productId);
            seen.add(it.productId);
            return (
              <li key={`${it.productId}:${it.sku}`} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:px-6">
                <div className="flex flex-1 gap-4">
                  <Link to={`/products/${it.productId}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-cream">
                    <img src={resolveImage(it.image)} onError={handleImageError} alt="" className="h-full w-full object-cover" />
                  </Link>
                  <div className="min-w-0">
                    <Link to={`/products/${it.productId}`} className="line-clamp-2 font-semibold text-ink hover:text-primary">
                      {it.productName}
                    </Link>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <ColorSwatch color={it.color} size={12} /> {it.color}
                      </span>
                      <span>Size {it.size}</span>
                      <span className="font-mono text-xs">{it.sku}</span>
                    </p>
                    <p className="mt-1 text-[13px] text-muted">
                      {formatVND(it.unitPrice)} × {it.quantity}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <p className="font-bold text-ink tabular-nums">{formatVND(it.totalPrice)}</p>
                  {o.status === 'COMPLETED' &&
                    first &&
                    (review?.reviewId ? (
                      <div className="flex flex-col items-end gap-2">
                        <span className="inline-flex items-center gap-2 text-xs text-muted">
                          {review.status !== 'DELETED' && <RatingStars value={review.rating ?? 0} size={12} />}
                          {review.status === 'DELETED' ? 'Đánh giá đã xóa' : review.status === 'HIDDEN' ? 'Đánh giá đang bị ẩn' : 'Đã đánh giá'}
                        </span>
                        {review.status !== 'DELETED' && (
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => editReview(it, review.reviewId)} icon={<PencilLine size={14} />}>Sửa</Button>
                            <Button size="sm" variant="danger-soft" disabled={busy} onClick={() => setDeletingReview(review.reviewId)} icon={<Trash2 size={14} />}>Xóa</Button>
                          </div>
                        )}
                      </div>
                    ) : review?.canReview ? (
                      <Button size="sm" variant="secondary" icon={<Star size={14} />} onClick={() => setReviewing({ productId: it.productId, name: it.productName, image: it.image })}>
                        Đánh giá sản phẩm
                      </Button>
                    ) : null)}
                </div>
              </li>
            );
          })}
        </ul>
        <dl className="space-y-2.5 border-t border-line bg-[#fcfaf7] px-6 py-5 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Tạm tính</dt>
            <dd className="font-semibold tabular-nums">{formatVND(o.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Phí vận chuyển</dt>
            <dd className="font-semibold tabular-nums">{formatVND(o.shippingFee)}</dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-line pt-3">
            <dt className="font-semibold">Tổng thanh toán</dt>
            <dd className="text-xl font-bold text-primary tabular-nums">{formatVND(o.totalAmount)}</dd>
          </div>
        </dl>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="mb-4 font-semibold">Thông tin nhận hàng</h2>
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3">
              <UserRound size={17} className="mt-0.5 shrink-0 text-primary" />
              <span>
                <span className="font-semibold">{a.recipientName}</span> · {a.phone}
              </span>
            </li>
            <li className="flex gap-3">
              <MapPin size={17} className="mt-0.5 shrink-0 text-primary" />
              <span>
                {a.address}, {a.province}
              </span>
            </li>
            {a.note && (
              <li className="flex gap-3">
                <StickyNote size={17} className="mt-0.5 shrink-0 text-primary" />
                <span className="text-muted">{a.note}</span>
              </li>
            )}
          </ul>
        </div>
        <div className="card p-6">
          <h2 className="mb-4 font-semibold">Thanh toán</h2>
          <div className="flex items-start gap-3 text-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
              <Banknote size={20} />
            </span>
            <div>
              <PaymentInfo order={o} />
              {!isStripe(o) && <p className="mt-0.5 text-muted">
                {o.status === 'COMPLETED' ? `Đã thanh toán ${formatVND(o.totalAmount)} khi nhận hàng` : o.status === 'CANCELLED' ? 'Không phát sinh thanh toán' : `Thanh toán ${formatVND(o.totalAmount)} khi nhận hàng`}
              </p>}
              {awaitingPayment(o) && <p className="mt-2 text-muted">{resumePayload ? 'Bạn có thể tiếp tục phiên thanh toán hoặc hủy đơn.' : 'Nếu không thể quay lại phiên thanh toán ban đầu, bạn có thể hủy đơn và đặt lại.'}</p>}
              {resumePayload && <Button size="sm" className="mt-3" loading={busy} disabled={busy} onClick={resumePayment}>Tiếp tục thanh toán</Button>}
              {(awaitingPayment(o) || paymentStatus(o) === 'REFUND_PENDING') && <Button size="sm" variant="outline" className="mt-3" disabled={busy} onClick={reload}>Kiểm tra trạng thái</Button>}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        onConfirm={confirmReceived}
        loading={busy}
        title="Xác nhận đã nhận được hàng?"
        message={isStripe(o) ? 'Đơn hàng sẽ chuyển sang Hoàn thành. Chỉ xác nhận khi bạn đã nhận hàng.' : 'Đơn hàng sẽ chuyển sang Hoàn thành. Chỉ xác nhận khi bạn đã nhận hàng và thanh toán COD.'}
        confirmLabel="Đã nhận được hàng"
      />
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={cancel}
        loading={busy}
        tone="danger"
        title={`Hủy đơn hàng ${o.orderCode}?`}
        message={isStripe(o) ? 'Sản phẩm sẽ được hoàn lại kho. Nếu đã thanh toán, hệ thống sẽ xử lý hoàn tiền thử nghiệm.' : 'Sau khi hủy, sản phẩm sẽ được hoàn lại kho và bạn không thể khôi phục đơn hàng này.'}
        confirmLabel="Hủy đơn hàng"
        cancelLabel="Giữ đơn hàng"
        reason={{ label: 'Lý do hủy đơn', presets: CUSTOMER_CANCEL_REASONS, required: true }}
      />
      {reviewing && (
        <ReviewFormModal
          open
          onClose={() => setReviewing(null)}
          onSaved={reload}
          review={reviewing.review}
          product={{ _id: reviewing.productId, name: reviewing.name, image: reviewing.image }}
          orders={[{ orderId: o._id, orderCode: o.orderCode, completedAt: o.completedAt }]}
        />
      )}
      <ConfirmDialog open={!!deletingReview} onClose={() => setDeletingReview(null)} onConfirm={deleteReview} loading={busy} tone="danger" title="Xóa đánh giá?" message="Bạn sẽ không thể tạo lại đánh giá cho đơn hàng này." confirmLabel="Xóa đánh giá" />
      <p className="text-center text-xs text-muted">
        <PencilLine size={12} className="mr-1 inline" /> Tên sản phẩm và đơn giá được lưu tại thời điểm đặt hàng.
      </p>
    </div>
  );
}
