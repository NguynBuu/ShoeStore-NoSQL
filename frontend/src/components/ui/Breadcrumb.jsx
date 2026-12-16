import { Fragment } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/utils/format';

export default function Breadcrumb({ items, className }) {
  return (
    <nav aria-label="Breadcrumb" className={cn('text-[13px]', className)}>
      <ol className="flex flex-wrap items-center gap-1.5 text-muted">
        {items.map((it, i) => (
          <Fragment key={i}>
            {i > 0 && <ChevronRight size={13} className="text-[#b5b0a8]" aria-hidden />}
            <li className="min-w-0">
              {it.to ? (
                <Link to={it.to} className="transition hover:text-primary">
                  {it.label}
                </Link>
              ) : (
                <span className="line-clamp-1 font-medium text-ink" aria-current="page">
                  {it.label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
