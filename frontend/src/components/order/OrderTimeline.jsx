import { Check, CircleX, Clock3, PackageCheck, Truck, BadgeCheck } from 'lucide-react';
import { ORDER_FLOW, ORDER_STATUS } from '@/constants';
import { cn, formatDateTime } from '@/utils/format';

const ICONS = { PENDING: Clock3, CONFIRMED: BadgeCheck, SHIPPING: Truck, COMPLETED: PackageCheck, CANCELLED: CircleX };

export default function OrderTimeline({ order }) {
  const cancelled = order.status === 'CANCELLED';
  const reachedIndex = cancelled ? 0 : ORDER_FLOW.indexOf(order.status);
  const steps = cancelled ? ['PENDING', 'CANCELLED'] : ORDER_FLOW;

  const dateFor = (s, i) => {
    if (s === 'PENDING') return formatDateTime(order.createdAt);
    if (s === 'COMPLETED') return order.completedAt ? formatDateTime(order.completedAt) : null;
    if (s === 'CANCELLED') return formatDateTime(order.cancelledAt);
    if (i === reachedIndex) return formatDateTime(order.updatedAt);
    return i < reachedIndex ? 'Đã hoàn tất' : null;
  };

  return (
    <ol className="relative flex flex-col gap-6 sm:flex-row sm:gap-0">
      {steps.map((s, i) => {
        const Icon = ICONS[s];
        const done = cancelled ? true : i <= reachedIndex;
        const current = cancelled ? s === 'CANCELLED' : i === reachedIndex;
        const isCancel = s === 'CANCELLED';
        return (
          <li key={s} className="relative flex flex-1 gap-4 sm:flex-col sm:items-center sm:gap-3 sm:text-center">
            {i < steps.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  'absolute top-10 left-5 h-[calc(100%-16px)] w-0.5 sm:top-5 sm:left-[calc(50%+24px)] sm:h-0.5 sm:w-[calc(100%-48px)]',
                  (cancelled ? true : i < reachedIndex) ? (cancelled ? 'bg-danger/30' : 'bg-primary') : 'bg-line',
                )}
              />
            )}
            <span
              className={cn(
                'relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-4 ring-white transition',
                isCancel ? 'bg-danger text-white' : done ? 'bg-primary text-white' : 'bg-cream text-muted',
                current && !isCancel && 'shadow-[0_0_0_6px_rgba(205,231,224,0.9)]',
              )}
            >
              {done && !current && !isCancel ? <Check size={18} strokeWidth={2.5} /> : <Icon size={18} />}
            </span>
            <div>
              <p className={cn('text-sm font-semibold', isCancel ? 'text-danger' : done ? 'text-ink' : 'text-muted')}>{ORDER_STATUS[s].label}</p>
              <p className="mt-0.5 text-xs text-muted">{dateFor(s, i) ?? 'Chưa đến bước này'}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
