import Badge from '@/components/ui/Badge';
import { isStripe, paymentMethodLabel, paymentStatus } from '@/utils/payment';

const statuses = {
  UNPAID: ['Chưa thanh toán', 'warning'],
  PAID: ['Đã thanh toán', 'success'],
  VOIDED: ['Đã hủy thanh toán', 'neutral'],
  REFUND_PENDING: ['Chờ hoàn tiền', 'warning'],
  REFUNDED: ['Đã hoàn tiền', 'success'],
};

export default function PaymentInfo({ order, compact = false }) {
  const [label, tone] = statuses[paymentStatus(order)] ?? ['Chưa xác định', 'neutral'];
  return (
    <div className="flex flex-col items-start gap-1">
      <span className={compact ? 'text-xs text-muted' : 'font-semibold'}>{compact && !isStripe(order) ? 'COD' : paymentMethodLabel(order)}</span>
      <Badge tone={tone} size="sm">{label}</Badge>
      {paymentStatus(order) === 'REFUND_PENDING' && ['failed', 'canceled'].includes(order.payment?.refundProviderStatus) &&
        <span className="text-xs text-warning">Hoàn tiền chưa thành công, đang chờ xử lý.</span>}
    </div>
  );
}
