import { cn } from '@/utils/format';
import { EmptyState, ErrorState, Skeleton } from './States';
const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' };

export default function DataTable({
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  empty,
  minWidth = 760,
  footer,
  className,
  rowClassName,
}) {
  const showSkeleton = loading && !rows?.length;
  return (
    <div className={cn('card overflow-hidden', className)}>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="table-base" style={{ minWidth }}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cn(ALIGN[c.align ?? 'left'], c.className)} style={{ width: c.width }} scope="col">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={cn(loading && rows?.length ? 'opacity-60 transition-opacity' : '')}>
            {showSkeleton &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={`s${i}`}>
                  {columns.map((c) => (
                    <td key={c.key}>
                      <Skeleton className="h-4 w-[70%]" />
                    </td>
                  ))}
                </tr>
              ))}
            {!loading && error && !rows?.length && (
              <tr>
                <td colSpan={columns.length}>
                  <ErrorState message={error.message} onRetry={onRetry} />
                </td>
              </tr>
            )}
            {!showSkeleton && !error && rows && rows.length === 0 && (
              <tr className="hover:bg-transparent">
                <td colSpan={columns.length}>
                  <EmptyState compact title={empty?.title ?? 'Không có dữ liệu'} description={empty?.description} icon={empty?.icon} action={empty?.action} />
                </td>
              </tr>
            )}
            {rows?.map((row, i) => (
              <tr key={rowKey(row)} className={rowClassName?.(row)}>
                {columns.map((c) => (
                  <td key={c.key} className={cn(ALIGN[c.align ?? 'left'], c.className)}>
                    {c.render(row, i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer && <div className="border-t border-line-soft px-4 py-3.5 sm:px-5">{footer}</div>}
    </div>
  );
}
