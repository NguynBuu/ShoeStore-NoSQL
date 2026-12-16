import { cn } from '@/utils/format';
import { Skeleton } from './States';

const TONES = {
  mint: 'bg-mint text-primary',
  blush: 'bg-blush text-[#8a4238]',
  beige: 'bg-beige text-[#74532f]',
  sage: 'bg-sage text-primary',
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warning-soft text-warning',
  neutral: 'bg-cream text-ink',
};
export default function KpiCard({ label, value, icon, tone = 'mint', hint, loading, active, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={onClick ? !!active : undefined}
      className={cn(
        'card flex w-full items-start gap-4 p-5 text-left transition',
        onClick && 'hover:-translate-y-0.5 hover:shadow-soft',
        active && 'border-primary ring-1 ring-primary',
      )}
    >
      <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', TONES[tone])}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium text-muted">{label}</span>
        {loading ? (
          <Skeleton className="mt-2 h-7 w-24" />
        ) : (
          <span className="mt-1 block truncate text-[24px] leading-tight font-bold tracking-tight text-ink tabular-nums">{value}</span>
        )}
        {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      </span>
    </Tag>
  );
}
