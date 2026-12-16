import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/utils/format';
function pages(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current, current - 1, current + 1]);
  const list = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out = [];
  list.forEach((n, i) => {
    if (i && n - list[i - 1] > 1) out.push('…');
    out.push(n);
  });
  return out;
}

export default function Pagination({ page, totalPages, onChange, totalElements, size, unit = 'mục', className }) {
  const from = totalElements && size ? (page - 1) * size + 1 : 0;
  const to = totalElements && size ? Math.min(page * size, totalElements) : 0;
  if (totalPages <= 1 && !totalElements) return null;
  return (
    <nav aria-label="Phân trang" className={cn('flex flex-col items-center justify-between gap-3 sm:flex-row', className)}>
      {totalElements !== undefined && size ? (
        <p className="text-[13px] text-muted">
          Hiển thị <span className="font-semibold text-ink">{totalElements ? `${from}–${to}` : 0}</span> trên{' '}
          <span className="font-semibold text-ink">{totalElements}</span> {unit}
        </p>
      ) : (
        <span />
      )}
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            onClick={() => onChange(page - 1)}
            disabled={page <= 1}
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink transition hover:bg-cream disabled:pointer-events-none disabled:opacity-35"
            aria-label="Trang trước"
          >
            <ChevronLeft size={17} />
          </button>
          {pages(page, totalPages).map((p, i) =>
            p === '…' ? (
              <span key={`e${i}`} className="w-7 text-center text-sm text-muted">
                …
              </span>
            ) : (
              <button
                key={p}
                onClick={() => onChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={cn(
                  'h-9 min-w-9 rounded-full px-2 text-sm font-semibold tabular-nums transition',
                  p === page ? 'bg-primary text-white' : 'text-ink hover:bg-cream',
                )}
              >
                {p}
              </button>
            ),
          )}
          <button
            onClick={() => onChange(page + 1)}
            disabled={page >= totalPages}
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink transition hover:bg-cream disabled:pointer-events-none disabled:opacity-35"
            aria-label="Trang sau"
          >
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </nav>
  );
}
