import { CloudOff, PackageOpen, RotateCw } from 'lucide-react';
import { cn } from '@/utils/format';
import Button from './Button';

export function Skeleton({ className }) {
  return <div className={cn('skeleton', className)} aria-hidden />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-10' : 'px-6 py-16', className)}>
      <div className="relative mb-5">
        <div className="absolute inset-0 -m-3 rounded-full bg-brand-gradient-soft blur-md" aria-hidden />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-white text-primary shadow-soft ring-1 ring-line">
          {icon ?? <PackageOpen size={26} strokeWidth={1.6} />}
        </span>
      </div>
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }) {
  return (
    <EmptyState
      className={className}
      icon={<CloudOff size={26} strokeWidth={1.6} className="text-danger" />}
      title="Không thể tải dữ liệu"
      description={message ?? 'Đã có lỗi xảy ra khi kết nối máy chủ. Vui lòng thử lại.'}
      action={
        onRetry && (
          <Button variant="outline" icon={<RotateCw size={16} />} onClick={onRetry}>
            Thử lại
          </Button>
        )
      }
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-white">
      <Skeleton className="aspect-square rounded-none" />
      <div className="space-y-2.5 p-4">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-5 w-28" />
      </div>
    </div>
  );
}

export function PageLoader({ label = 'Đang tải…' }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-muted" role="status">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-mint border-t-primary" />
      <span className="text-sm">{label}</span>
    </div>
  );
}
