import { CATEGORY_STATUS, LOW_STOCK_THRESHOLD, ORDER_STATUS, PRODUCT_STATUS, REVIEW_STATUS, USER_STATUS, VARIANT_STATUS } from '@/constants';
import { cn } from '@/utils/format';

const TONE = {
  neutral: 'bg-[#f1eee9] text-[#5b605d]',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  mint: 'bg-mint text-primary',
  blush: 'bg-blush text-[#8a4238]',
  beige: 'bg-beige text-[#74532f]',
};
const DOT = {
  neutral: 'bg-[#8d928f]',
  success: 'bg-success',
  warning: 'bg-[#d08a1f]',
  danger: 'bg-danger',
  info: 'bg-info',
  mint: 'bg-primary',
  blush: 'bg-[#c9665a]',
  beige: 'bg-[#a77b4b]',
};
export default function Badge({ tone = 'neutral', dot, children, className, size = 'md' }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        TONE[tone],
        className,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', DOT[tone])} />}
      {children}
    </span>
  );
}

const MAPS = {
  order: ORDER_STATUS,
  product: PRODUCT_STATUS,
  category: CATEGORY_STATUS,
  user: USER_STATUS,
  review: REVIEW_STATUS,
  variant: VARIANT_STATUS,
};

export function StatusBadge({ type, value, size }) {
  const map = MAPS[type];
  const meta = map[value] ?? { label: value, tone: 'neutral' };
  return (
    <Badge tone={meta.tone} dot size={size}>
      {meta.label}
    </Badge>
  );
}

export function StockBadge({ stock, size }) {
  if (stock <= 0)
    return (
      <Badge tone="danger" size={size}>
        Hết hàng
      </Badge>
    );
  if (stock <= LOW_STOCK_THRESHOLD)
    return (
      <Badge tone="warning" size={size}>
        Sắp hết
      </Badge>
    );
  return (
    <Badge tone="success" size={size}>
      Còn hàng
    </Badge>
  );
}
