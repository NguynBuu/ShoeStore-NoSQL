import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight, PackageSearch, Star, XCircle } from 'lucide-react';
import { CUSTOMER_CANCEL_REASONS, ORDER_STATUS, ORDER_STATUS_ORDER } from '@/constants';
import { useAsync, useDebounce, useDocumentTitle } from '@/hooks/useAsync';
import { orderService } from '@/services/orderService';
import { useToast } from '@/context/ToastContext';
import { cn, formatDateTime, formatVND, resolveImage, handleImageError } from '@/utils/format';
import Tabs from '@/components/ui/Tabs';
import SearchInput from '@/components/ui/SearchInput';
import Pagination from '@/components/ui/Pagination';
import Button, { LinkButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import PaymentInfo from '@/components/order/PaymentInfo';
import { canAdvanceOrder, isStripe } from '@/utils/payment';

export default function OrderHistoryPage() {
  useDocumentTitle('Đơn hàng của tôi');
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [page, setPage] = useState(1);
  const [receiveId, setReceiveId] = useState(null);
  const [cancelId, setCancelId] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAsync((signal) => orderService.listMine({ q: dq, status, page }, signal), [dq, status, page]);
  useEffect(() => { if (data && data.page.page > Math.max(1, data.page.totalPages)) setPage(Math.max(1, data.page.totalPages)); }, [data]);

  const confirmReceived = async () => {
    if (!receiveId) return;
    setBusy(true);
    try {
      await orderService.confirmReceived(receiveId);
      toast.success('Đã xác nhận nhận hàng', 'Bạn có thể đánh giá sản phẩm đã nhận.');
    } catch (e) {
      toast.error('Không thể xác nhận nhận hàng', e.message);
    } finally {
      setReceiveId(null);
      reload();
      setBusy(false);
    }
  };

  const cancel = async (reason) => {
    if (!cancelId) return;
    setBusy(true);
    try {
      const o = await orderService.cancelMine(cancelId, reason ?? '');
      toast.success('Đã hủy đơn hàng', `Đơn ${o.orderCode} đã được hủy và hoàn lại tồn kho.`);
      setCancelId(null);
    } catch (e) {
      toast.error('Không thể hủy đơn hàng', e.message);
    } finally {
      setCancelId(null);
      reload();
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[34px] font-semibold sm:text-[38px]">Đơn hàng của tôi</h1>
          <p className="mt-1 text-sm text-muted">Theo dõi trạng thái, hủy đơn đang chờ xác nhận và đánh giá sản phẩm đã nhận.</p>
        </div>
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Tìm theo mã đơn hàng…" className="w-full sm:w-72" />
      </div>

      <Tabs
        label="Lọc theo trạng thái"
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        tabs={[{ id: '', label: 'Tất cả', count: data?.total }, ...ORDER_STATUS_ORDER.map((s) => ({ id: s, label: ORDER_STATUS[s].label, count: data?.counts[s] }))]}
      />

      <div className="mt-6">
        {error ? (
          <div className="card">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : loading && !data ? (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-44 rounded-card" />
            ))}
          </div>
        ) : data && data.page.totalElements === 0 ? (
          <div className="card">
            <EmptyState
              icon={<PackageSearch size={26} strokeWidth={1.6} />}
              title={q || status ? 'Không tìm thấy đơn hàng phù hợp' : 'Bạn chưa có đơn hàng nào'}
              description={q || status ? 'Thử đổi từ khóa hoặc trạng thái khác.' : 'Hãy chọn cho mình một đôi giày ưng ý và đặt hàng ngay hôm nay.'}
              action={!q && !status ? <LinkButton to="/products">Mua sắm ngay</LinkButton> : undefined}
            />
          </div>
        ) : (
          <ul className={cn('space-y-4 transition-opacity', loading && 'opacity-60')}>
            {data?.page.content.map((o) => {
              const qty = o.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <li key={o._id} className="card overflow-hidden transition hover:shadow-soft">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft bg-[#fcfaf7] px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <span className="font-mono font-bold text-ink">{o.orderCode}</span>
                      <span className="text-muted">{formatDateTime(o.createdAt)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <PaymentInfo order={o} compact />
                      <StatusBadge type="order" value={o.status} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-3">
                      <div className="flex -space-x-3">
                        {o.items.slice(0, 3).map((it) => (
                          <img key={`${it.productId}:${it.sku}`} src={resolveImage(it.image)} onError={handleImageError} alt="" className="h-16 w-16 rounded-xl border-2 border-white bg-cream object-cover" />
                        ))}
                      </div>
                      {o.items.length > 3 && <span className="text-sm text-muted">+{o.items.length - 3}</span>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 font-semibold text-ink">{o.items[0].productName}</p>
                      <p className="text-[13px] text-muted">
                        {o.items[0].color} · Size {o.items[0].size}
                        {o.items.length > 1 && ` và ${o.items.length - 1} sản phẩm khác`} · {qty} sản phẩm
                      </p>
                      {o.status === 'CANCELLED' && o.cancelReason && <p className="mt-1 text-[13px] text-danger">Lý do hủy: {o.cancelReason}</p>}
                    </div>
                    <div className="sm:text-right">
                      <p className="text-xs text-muted">Tổng thanh toán</p>
                      <p className="text-lg font-bold text-primary tabular-nums">{formatVND(o.totalAmount)}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft px-5 py-3">
                    {o.status === 'SHIPPING' && canAdvanceOrder(o) && (
                      <Button size="sm" onClick={() => setReceiveId(o._id)} disabled={busy}>Đã nhận được hàng</Button>
                    )}
                    {o.status === 'PENDING' && (
                      <Button size="sm" variant="danger-soft" icon={<XCircle size={15} />} onClick={() => setCancelId(o._id)}>
                        Hủy đơn
                      </Button>
                    )}
                    {o.status === 'COMPLETED' && (
                      <LinkButton to={`/account/orders/${o._id}#review`} size="sm" variant="secondary" icon={<Star size={15} />}>
                        Đánh giá sản phẩm
                      </LinkButton>
                    )}
                    <LinkButton to={`/account/orders/${o._id}`} size="sm" variant="outline" iconRight={<ChevronRight size={15} />}>
                      Xem chi tiết
                    </LinkButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {data && data.page.totalElements > 0 && (
          <Pagination className="mt-6" page={data.page.page} totalPages={data.page.totalPages} totalElements={data.page.totalElements} size={data.page.size} unit="đơn hàng" onChange={setPage} />
        )}
      </div>

      <ConfirmDialog
        open={!!receiveId}
        onClose={() => setReceiveId(null)}
        onConfirm={confirmReceived}
        loading={busy}
        title="Xác nhận đã nhận được hàng?"
        message={isStripe(data?.page.content.find((o) => o._id === receiveId)) ? 'Đơn hàng sẽ chuyển sang Hoàn thành. Chỉ xác nhận khi bạn đã nhận hàng.' : 'Đơn hàng sẽ chuyển sang Hoàn thành. Chỉ xác nhận khi bạn đã nhận hàng và thanh toán COD.'}
        confirmLabel="Đã nhận được hàng"
      />
      <ConfirmDialog
        open={!!cancelId}
        onClose={() => setCancelId(null)}
        onConfirm={cancel}
        loading={busy}
        tone="danger"
        title="Hủy đơn hàng này?"
        message={isStripe(data?.page.content.find((o) => o._id === cancelId)) ? 'Sản phẩm sẽ được hoàn lại kho. Nếu đã thanh toán, hệ thống sẽ xử lý hoàn tiền thử nghiệm.' : 'Chỉ đơn hàng đang chờ xác nhận mới có thể hủy. Sản phẩm sẽ được hoàn lại kho ngay sau khi hủy.'}
        confirmLabel="Hủy đơn hàng"
        cancelLabel="Giữ đơn hàng"
        reason={{ label: 'Lý do hủy đơn', presets: CUSTOMER_CANCEL_REASONS, required: true, placeholder: 'Chọn lý do ở trên hoặc nhập lý do khác' }}
      />
      <p className="sr-only">
        <Link to="/products">Tiếp tục mua sắm</Link>
      </p>
    </div>
  );
}
