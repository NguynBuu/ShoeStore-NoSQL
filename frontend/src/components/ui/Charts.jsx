import { useState } from 'react';
import { cn, resolveImage } from '@/utils/format';

function niceMax(v) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}
export function BarChart({ data, format, axisFormat, height = 240 }) {
  const [hover, setHover] = useState(null);
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((t) => t * max);
  const peak = Math.max(...data.map((d) => d.value));
  return (
    <div className="flex gap-3" role="img" aria-label={`Biểu đồ cột: ${data.map((d) => `${d.label} ${format(d.value)}`).join(', ')}`}>
      <div className="flex flex-col justify-between pb-6 text-right text-[11px] text-muted tabular-nums" style={{ height: height + 24 }}>
        {ticks.map((t) => (
          <span key={t} className="-translate-y-1/2 leading-none">
            {(axisFormat ?? format)(t)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height }}>
          {ticks.map((t, i) => (
            <div key={t} className={cn('absolute inset-x-0 border-t', i === ticks.length - 1 ? 'border-line' : 'border-dashed border-line-soft')} style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-1.5 sm:gap-3">
            {data.map((d, i) => {
              const h = (d.value / max) * 100;
              const isPeak = d.value === peak && peak > 0;
              return (
                <div
                  key={d.label}
                  className="relative flex h-full flex-1 items-end justify-center"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                >
                  <div
                    className={cn(
                      'w-full max-w-[46px] rounded-t-[8px] transition-all duration-500',
                      hover === i ? 'bg-primary' : isPeak ? 'bg-primary/85' : 'bg-gradient-to-t from-mint to-[#b9ddd3]',
                    )}
                    style={{ height: `${Math.max(h, d.value > 0 ? 2 : 0)}%` }}
                  />
                  {hover === i && (
                    <div
                      className="pointer-events-none absolute z-10 -translate-y-2 rounded-lg bg-ink px-2.5 py-1.5 text-center text-xs whitespace-nowrap text-white shadow-lift"
                      style={{ bottom: `${h}%` }}
                    >
                      <div className="font-semibold">{format(d.value)}</div>
                      {d.meta && <div className="text-[11px] text-white/70">{d.meta}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-2 flex gap-1.5 sm:gap-3">
          {data.map((d) => (
            <span key={d.label} className="flex-1 truncate text-center text-[11px] text-muted">
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DonutChart({ data, centerLabel }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = 46;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row lg:flex-col xl:flex-row">
      <div className="relative h-[170px] w-[170px] shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" role="img" aria-label={data.map((d) => `${d.label}: ${d.value}`).join(', ')}>
          <circle cx="60" cy="60" r={r} fill="none" stroke="#F3EFE9" strokeWidth="14" />
          {total > 0 &&
            data.map((d) => {
              const len = (d.value / total) * circ;
              const el = (
                <circle
                  key={d.label}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="none"
                  stroke={d.color}
                  strokeWidth="14"
                  strokeDasharray={`${Math.max(len - 1.2, 0)} ${circ}`}
                  strokeDashoffset={-offset}
                  className="transition-all duration-500"
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[28px] leading-none font-bold text-ink tabular-nums">{total}</span>
          <span className="mt-1 text-xs text-muted">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full space-y-2.5">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2.5 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
            <span className="flex-1 text-ink">{d.label}</span>
            <span className="font-semibold text-ink tabular-nums">{d.value}</span>
            <span className="w-11 text-right text-xs text-muted tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HBarChart({ data, format, sub }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <ul className="space-y-4">
      {data.map((d, i) => (
        <li key={d.label} className="flex items-center gap-3">
          <span className="w-4 text-xs font-bold text-muted tabular-nums">{i + 1}</span>
          {d.image && <img src={resolveImage(d.image)} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-cream object-cover" />}
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-medium text-ink">{d.label}</span>
              <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">{format(d.value)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-cream">
              <div className="h-full rounded-full bg-gradient-to-r from-primary to-[#7fb3a5] transition-all duration-700" style={{ width: `${(d.value / max) * 100}%` }} />
            </div>
            {sub && d.meta && <span className="mt-1 block text-[11px] text-muted">{sub(d)}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}
