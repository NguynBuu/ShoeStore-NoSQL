import { useState } from 'react';
import { ArrowRight, XCircle } from 'lucide-react';
import { ORDER_NEXT_ACTION, ORDER_STATUS, ORDER_TRANSITIONS } from '@/constants';
import { orderService } from '@/services/orderService';
import { useToast } from '@/context/ToastContext';
import Button from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { canAdvanceOrder, isStripe } from '@/utils/payment';

const ADMIN_CANCEL_REASONS = ['Không liên hệ được với khách hàng', 'Khách hàng yêu cầu hủy qua hotline', 'Sản phẩm bị lỗi khi kiểm tra trước giao', 'Địa chỉ giao hàng không hợp lệ'];

/** Forward-only status actions shared by the order list and order detail pages. */
export default function OrderActions({ order, size = 'sm', compact, onChanged }) {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const next = canAdvanceOrder(order) ? ORDER_NEXT_ACTION[order.status] : undefined;
  const canCancel = ORDER_TRANSITIONS[order.status].includes('CANCELLED');
  if (!next && !canCancel) return compact ? <span className="text-xs text-muted">—</span> : null;

  const run = async (reason) => {
    setBusy(true);
    try {
      if (dialog === 'cancel') {
        await orderService.updateStatus(order._id, 'CANCELLED', reason);
        toast.success('Đã hủy đơn hàng', `${order.orderCode} · tồn kho đã được hoàn lại.`);
      } else if (next) {
        await orderService.updateStatus(order._id, next.next);
        toast.success('Đã cập nhật trạng thái', `${order.orderCode} → ${ORDER_STATUS[next.next].label}`);
      }
      setDialog(null);
    } catch (e) {
      toast.error('Không thể cập nhật đơn hàng', e.message);
    } finally {
      setBusy(false);
      onChanged?.();
    }
  };

  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {order.status === 'PENDING' && !canAdvanceOrder(order) && <span className="self-center text-xs text-warning">Chờ thanh toán</span>}
      {next && (
        <Button size={size} variant="primary" iconRight={!compact ? <ArrowRight size={15} /> : undefined} onClick={() => setDialog('next')}>
          {next.label}
        </Button>
      )}
      {canCancel && (
        <Button size={size} variant="danger-soft" icon={<XCircle size={15} />} onClick={() => setDialog('cancel')}>
          {compact ? 'Hủy' : 'Hủy đơn'}
        </Button>
      )}
      <ConfirmDialog
        open={dialog === 'next'}
        onClose={() => setDialog(null)}
        onConfirm={() => run()}
        loading={busy}
        title={`${next?.label} ${order.orderCode}?`}
        message={next && <>Trạng thái đơn sẽ chuyển từ <strong>{ORDER_STATUS[order.status].label}</strong> sang <strong>{ORDER_STATUS[next.next].label}</strong>. Không thể chuyển ngược trạng thái.{next.next === 'COMPLETED' && ' Khách hàng sẽ có thể đánh giá sản phẩm sau khi hoàn thành.'}</>}
        confirmLabel={next?.label}
      />
      <ConfirmDialog
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        onConfirm={run}
        loading={busy}
        tone="danger"
        title={`Hủy đơn hàng ${order.orderCode}?`}
        message={isStripe(order) ? 'Tồn kho sẽ được hoàn lại đúng một lần. Nếu đã thanh toán, hệ thống sẽ xử lý hoàn tiền thử nghiệm.' : 'Tồn kho của các sản phẩm trong đơn sẽ được hoàn lại đúng một lần. Thao tác không thể hoàn tác.'}
        confirmLabel="Hủy đơn hàng"
        cancelLabel="Đóng"
        reason={{ label: 'Lý do hủy (bắt buộc)', presets: ADMIN_CANCEL_REASONS, required: true }}
      />
    </div>
  );
}
