import { Link, useParams } from 'react-router';
import { ArrowLeft, Banknote, CalendarDays, CircleAlert, Mail, MapPin, Phone, ReceiptText, StickyNote, UserRound } from 'lucide-react';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { orderService } from '@/services/orderService.mock';
import { formatDate, formatDateTime, formatVND, resolveImage } from '@/utils/format';
import { StatusBadge } from '@/components/ui/Badge';
import ColorSwatch from '@/components/ui/ColorSwatch';
import { EmptyState, PageLoader } from '@/components/ui/States';
import OrderTimeline from '@/components/order/OrderTimeline';
import OrderActions from '@/components/admin/OrderActions';

export default function AdminOrderDetailPage() {
  const { id = '' } = useParams();
  const { data, loading, error } = useAsync(() => orderService.adminGet(id), [id]);
  useDocumentTitle(data ? `Đơn ${data.order.orderCode}` : 'Chi tiết đơn hàng');
  if (loading && !data) return <PageLoader />;
  if (error || !data) return <EmptyState title="Không tìm thấy đơn hàng" description={error?.message} action={<Link to="/admin/orders" className="btn btn-primary">Về danh sách đơn</Link>} />;
  const { order: o, customer, customerOrders } = data;
  const a = o.shippingAddress;

  return (
    <div className="space-y-6">
      <Link to="/admin/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft size={16} /> Quản lý đơn hàng
      </Link>

      <div className="rounded-[18px] border border-line bg-brand-gradient-soft p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-mono text-[26px] font-bold tracking-wide">{o.orderCode}</h1>
              <StatusBadge type="order" value={o.status} />
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
              <CalendarDays size={15} /> Đặt lúc {formatDateTime(o.createdAt)} · Cập nhật {formatDateTime(o.updatedAt)}
            </p>
          </div>
          <OrderActions order={o} size="md" />
        </div>
      </div>

      <div className="card p-6">
        <h2 className="mb-6 font-semibold">Tiến trình đơn hàng</h2>
        <OrderTimeline order={o} />
        {o.status === 'CANCELLED' && (
          <div className="mt-6 flex items-start gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            <CircleAlert size={18} className="mt-0.5 shrink-0" />
            <span><strong>Lý do hủy:</strong> {o.cancelReason} · Tồn kho đã được hoàn lại.</span>
          </div>
        )}
        {o.status === 'COMPLETED' && <p className="mt-6 rounded-xl bg-success-soft px-4 py-3 text-sm text-success">Đơn hàng đã hoàn thành — khách hàng có thể đánh giá các sản phẩm đã mua.</p>}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="card overflow-hidden">
          <div className="border-b border-line-soft px-6 py-4">
            <h2 className="font-semibold">Sản phẩm ({o.items.reduce((s, i) => s + i.quantity, 0)})</h2>
            <p className="text-xs text-muted">Tên và đơn giá được lưu tại thời điểm đặt hàng</p>
          </div>
          <div className="scrollbar-thin overflow-x-auto">
            <table className="table-base min-w-[620px]">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Phân loại</th>
                  <th className="text-right">Đơn giá</th>
                  <th className="text-center">SL</th>
                  <th className="text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((it) => (
                  <tr key={it.sku}>
                    <td>
                      <div className="flex items-center gap-3">
                        <img src={resolveImage(it.image)} alt="" className="h-12 w-12 rounded-lg bg-cream object-cover" />
                        <div className="min-w-0">
                          <p className="line-clamp-1 font-semibold">{it.productName}</p>
                          <p className="font-mono text-xs text-muted">{it.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5 text-[13px]"><ColorSwatch color={it.color} size={12} />{it.color} · Size {it.size}</span>
                    </td>
                    <td className="text-right tabular-nums">{formatVND(it.unitPrice)}</td>
                    <td className="text-center tabular-nums">{it.quantity}</td>
                    <td className="text-right font-semibold tabular-nums">{formatVND(it.totalPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="space-y-2.5 border-t border-line bg-[#fcfaf7] px-6 py-5 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Tạm tính</dt><dd className="font-semibold tabular-nums">{formatVND(o.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Phí vận chuyển</dt><dd className="font-semibold tabular-nums">{formatVND(o.shippingFee)}</dd></div>
            <div className="flex items-baseline justify-between border-t border-line pt-3"><dt className="font-semibold">Tổng tiền</dt><dd className="text-xl font-bold text-primary tabular-nums">{formatVND(o.totalAmount)}</dd></div>
          </dl>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-4 font-semibold">Khách hàng</h2>
            {customer ? (
              <ul className="space-y-2.5 text-sm">
                <li className="flex gap-2.5"><UserRound size={16} className="mt-0.5 text-primary" /> <span className="font-semibold">{customer.fullName}</span></li>
                <li className="flex gap-2.5"><Mail size={16} className="mt-0.5 text-primary" /> {customer.email}</li>
                <li className="flex gap-2.5"><Phone size={16} className="mt-0.5 text-primary" /> {customer.phone}</li>
                <li className="flex gap-2.5 text-muted"><CalendarDays size={16} className="mt-0.5 text-primary" /> Đăng ký {formatDate(customer.createdAt)} · {customerOrders} đơn hàng</li>
                <li className="pt-1"><StatusBadge type="user" value={customer.status} size="sm" /></li>
              </ul>
            ) : (
              <p className="text-sm text-muted">Không tìm thấy thông tin khách hàng.</p>
            )}
          </section>
          <section className="card p-5">
            <h2 className="mb-4 font-semibold">Người nhận</h2>
            <ul className="space-y-2.5 text-sm">
              <li className="flex gap-2.5"><UserRound size={16} className="mt-0.5 text-primary" /> <span><span className="font-semibold">{a.recipientName}</span> · {a.phone}</span></li>
              <li className="flex gap-2.5"><MapPin size={16} className="mt-0.5 shrink-0 text-primary" /> {a.address}, {a.province}</li>
              {a.note && <li className="flex gap-2.5 text-muted"><StickyNote size={16} className="mt-0.5 shrink-0 text-primary" /> {a.note}</li>}
            </ul>
          </section>
          <section className="card p-5">
            <h2 className="mb-4 font-semibold">Thanh toán</h2>
            <div className="flex items-start gap-3 text-sm">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-primary"><Banknote size={20} /></span>
              <div>
                <p className="font-semibold">COD – Thanh toán khi nhận hàng</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-muted"><ReceiptText size={14} /> {o.status === 'COMPLETED' ? 'Đã thu tiền' : o.status === 'CANCELLED' ? 'Không thu tiền' : 'Chưa thu tiền'}</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
