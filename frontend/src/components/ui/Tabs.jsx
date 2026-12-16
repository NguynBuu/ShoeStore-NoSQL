import { useRef } from 'react';
import { cn } from '@/utils/format';
export default function Tabs({ tabs, value, onChange, variant = 'underline', className, label }) {
  const refs = useRef([]);
  const onKey = (e, i) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (i + dir + tabs.length) % tabs.length;
    refs.current[next]?.focus();
    onChange(tabs[next].id);
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'scrollbar-thin flex overflow-x-auto',
        variant === 'underline' ? 'gap-6 border-b border-line' : 'gap-2',
        className,
      )}
    >
      {tabs.map((t, i) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 text-sm font-semibold whitespace-nowrap transition',
              variant === 'underline'
                ? cn('-mb-px border-b-2 pt-1 pb-3', active ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink')
                : cn('rounded-full px-4 py-2', active ? 'bg-primary text-white' : 'bg-white text-ink ring-1 ring-line hover:ring-primary'),
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-px text-[11px] tabular-nums',
                  variant === 'pill' && active ? 'bg-white/20 text-white' : active ? 'bg-mint text-primary' : 'bg-cream text-muted',
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
