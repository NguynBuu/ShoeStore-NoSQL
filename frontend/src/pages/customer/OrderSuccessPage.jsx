import { useEffect } from 'react';
import { useParams } from 'react-router';
import { ArrowRight, Banknote, CalendarDays, Check, Clock, MapPin, Receipt, UserRound, XCircle } from 'lucide-react';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { orderService } from '@/services/orderService';
import { formatDateTime, formatVND } from '@/utils/format';
import { LinkButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States';
import PaymentInfo from '@/components/order/PaymentInfo';
import { awaitingPayment, isStripe, paymentStatus, saveStripeResume } from '@/utils/payment';
import { useAuth } from '@/context/AuthContext';
import Button from '@/components/ui/Button';

export default function OrderSuccessPage() {
  useDocumentTitle('Kết quả đặt hàng');
  const { user } = useAuth();
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useAsync((signal) => orderService.getMine(id, signal), [id]);
  useEffect(() => {
    if (!data || !isStripe(data.order)) return;
    if (!awaitingPayment(data.order)) saveStripeResume(user._id, id, null);
    if (awaitingPayment(data.order) || paymentStatus(data.order) === 'REFUND_PENDING') {
      const timer = setTimeout(reload, 8000);
      return () => clearTimeout(timer);
    }
  }, [data, id, user._id, reload]);
  if (loading && !data) return <PageLoader />;
  if (error && ![400, 404].includes(error.status)) return <ErrorState message={error.message} onRetry={reload} />;
  if (error || !data)
    return (
      <div className="container-shop py-16">
        <EmptyState title="Không tìm thấy đơn hàng" description={error?.message} action={<LinkButton to="/account/orders">Xem đơn hàng của tôi</LinkButton>} />
      </div>
    );
  const o = data.order;
  const cancelled = o.status === 'CANCELLED';
  const pending = isStripe(o) && paymentStatus(o) !== 'PAID' && !cancelled;
  const a = o.shippingAddress;
  return (
    <div className="bg-brand-gradient-soft">
      <div className="container-shop py-12 lg:py-16">
        <div className="mx-auto max-w-[680px] animate-fade-up">
          <div className="card overflow-hidden">
            <div className="bg-brand-gradient px-6 pt-10 pb-8 text-center">
              <span className="mx-auto flex h-20 w-20 animate-scale-in items-center justify-center rounded-full bg-white shadow-lift">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white">
                  {cancelled ? <XCircle size={30} /> : pending ? <Clock size={30} /> : <Check size={30} strokeWidth={3} />}
                </span>
              </span>
              <h1 className="mt-6 font-display text-[34px] font-semibold text-ink">{cancelled ? 'Đơn hàng đã hủy' : pending ? 'Đang chờ thanh toán' : 'Đặt hàng thành công!'}</h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-ink/75">{cancelled ? 'Xem trạng thái thanh toán và hoàn tiền trong chi tiết đơn hàng.' : pending ? 'Hệ thống đang chờ Stripe xác nhận. Bạn có thể kiểm tra lại hoặc tiếp tục thanh toán trong chi tiết đơn hàng.' : 'Cảm ơn bạn đã mua sắm tại ShoeStore. Chúng tôi sẽ liên hệ xác nhận đơn hàng trong thời gian sớm nhất.'}</p>
            </div>
            <div className="space-y-5 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-cream px-4 py-3.5">
                <span className="flex items-center gap-2 text-sm text-muted">
                  <Receipt size={17} className="text-primary" /> Mã đơn hàng
                </span>
                <span className="font-mono text-lg font-bold tracking-wide text-ink">{o.orderCode}</span>
                <StatusBadge type="order" value={o.status} />
              </div>
              <dl className="grid gap-5 sm:grid-cols-2">
                <div className="flex gap-3">
                  <CalendarDays size={18} className="mt-0.5 shrink-0 text-primary" />
                  <div>
                    <dt className="text-xs text-muted">Ngày đặt hàng</dt>
                    <dd className="text-sm font-semibold">{formatDateTime(o.createdAt)}</dd>
                  </div>
                </div>
                <div className="flex gap-3">
                  <UserRound size={18} className="mt-0.5 shrink-0 text-primary" />
                  <div>
                    <dt className="text-xs text-muted">Người nhận</dt>
                    <dd className="text-sm font-semibold">
                      {a.recipientName} · {a.phone}
                    </dd>
                  </div>
                </div>
                <div className="flex gap-3 sm:col-span-2">
                  <MapPin size={18} className="mt-0.5 shrink-0 text-primary" />
                  <div>
                    <dt className="text-xs text-muted">Địa chỉ giao hàng</dt>
                    <dd className="text-sm font-semibold">
                      {a.address}, {a.province}
                    </dd>
                    {a.note && <dd className="mt-0.5 text-xs text-muted">Ghi chú: {a.note}</dd>}
                  </div>
                </div>
                <div className="flex gap-3">
                  <Banknote size={18} className="mt-0.5 shrink-0 text-primary" />
                  <div>
                    <dt className="text-xs text-muted">Phương thức thanh toán</dt>
                    <dd className="mt-1"><PaymentInfo order={o} /></dd>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Receipt size={18} className="mt-0.5 shrink-0 text-primary" />
                  <div>
                    <dt className="text-xs text-muted">Tổng thanh toán ({o.items.reduce((s, i) => s + i.quantity, 0)} sản phẩm)</dt>
                    <dd className="text-lg font-bold text-primary tabular-nums">{formatVND(o.totalAmount)}</dd>
                  </div>
                </div>
              </dl>
              <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row">
                <LinkButton to={`/account/orders/${o._id}`} block size="lg">
                  Xem chi tiết đơn hàng
                </LinkButton>
                <LinkButton to="/products" variant="outline" block size="lg" iconRight={<ArrowRight size={17} />}>
                  Tiếp tục mua sắm
                </LinkButton>
              </div>
              {(pending || paymentStatus(o) === 'REFUND_PENDING') && <Button variant="outline" block onClick={reload}>Kiểm tra trạng thái thanh toán</Button>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
