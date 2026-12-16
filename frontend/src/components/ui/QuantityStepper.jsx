import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/utils/format';
export default function QuantityStepper({ value, onChange, min = 1, max = 99, disabled, size = 'md', label = 'Số lượng' }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const small = size === 'sm';
  const commit = (raw) => {
    const n = parseInt(raw, 10);
    const next = Number.isNaN(n) ? value : Math.min(Math.max(n, min), Math.max(min, max));
    setText(String(next));
    if (next !== value) onChange(next);
  };
  const btn = cn(
    'flex items-center justify-center text-ink transition hover:bg-cream disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent',
    small ? 'h-9 w-9' : 'h-11 w-11',
  );
  return (
    <div className={cn('inline-flex items-center rounded-full border border-line bg-white', disabled && 'opacity-60')}>
      <button type="button" className={cn(btn, 'rounded-l-full')} onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label="Giảm số lượng">
        <Minus size={small ? 14 : 16} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        className={cn('bg-transparent text-center font-semibold tabular-nums outline-none', small ? 'w-9 text-sm' : 'w-12 text-[15px]')}
        value={text}
        disabled={disabled}
        min={min}
        max={max}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && commit(e.target.value)}
      />
      <button type="button" className={cn(btn, 'rounded-r-full')} onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="Tăng số lượng">
        <Plus size={small ? 14 : 16} />
      </button>
    </div>
  );
}
