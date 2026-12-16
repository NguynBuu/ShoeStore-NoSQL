import { useState } from 'react';
import { Ruler } from 'lucide-react';
import { cn } from '@/utils/format';
import ColorSwatch from '@/components/ui/ColorSwatch';
import SizeGuideModal from './SizeGuideModal';
/** Lets shoppers pick a colour and EU size; unavailable/inactive/out-of-stock combinations are disabled. */
export default function VariantSelector({ variants, color, size, onColor, onSize, sizeError }) {
  const [guide, setGuide] = useState(false);
  const active = variants.filter((v) => v.status === 'ACTIVE');
  const colors = [...new Set(active.map((v) => v.color))];
  const sizes = [...new Set(active.map((v) => v.size))].sort((a, b) => a - b);
  const colorAvailable = (c) => active.some((v) => v.color === c && v.stock > 0);
  const sizeState = (s) => {
    const pool = active.filter((v) => v.size === s && (!color || v.color === color));
    if (!pool.length) return 'none';
    return pool.some((v) => v.stock > 0) ? 'ok' : 'out';
  };

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2.5 text-sm text-muted">
          Màu sắc: <span className="font-semibold text-ink">{color ?? 'Chưa chọn'}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {colors.map((c) => {
            const available = colorAvailable(c);
            const selected = c === color;
            return (
              <button
                key={c}
                type="button"
                onClick={() => onColor(c)}
                disabled={!available}
                aria-pressed={selected}
                title={available ? c : `${c} – hết hàng`}
                className={cn(
                  'relative flex items-center gap-2 rounded-full border py-1.5 pr-3.5 pl-1.5 text-[13px] font-medium transition',
                  selected ? 'border-primary bg-mint/50 text-primary ring-1 ring-primary' : 'border-line bg-white text-ink hover:border-primary',
                  !available && 'cursor-not-allowed opacity-45 hover:border-line',
                )}
              >
                <ColorSwatch color={c} size={24} />
                <span className={cn(!available && 'line-through')}>{c}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <div className="mb-2.5 flex items-center justify-between">
          <legend className="text-sm text-muted">
            Size (EU): <span className="font-semibold text-ink">{size ?? 'Chưa chọn'}</span>
          </legend>
          <button type="button" onClick={() => setGuide(true)} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline">
            <Ruler size={14} /> Hướng dẫn chọn size
          </button>
        </div>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
          {sizes.map((s) => {
            const st = sizeState(s);
            const selected = s === size;
            return (
              <button
                key={s}
                type="button"
                onClick={() => onSize(s)}
                disabled={st !== 'ok'}
                aria-pressed={selected}
                aria-label={`Size ${s}${st === 'out' ? ' – hết hàng' : st === 'none' ? ' – không có cho màu này' : ''}`}
                className={cn(
                  'relative h-11 overflow-hidden rounded-xl border text-sm font-semibold tabular-nums transition',
                  selected ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink hover:border-primary',
                  st !== 'ok' && 'cursor-not-allowed bg-[#faf8f5] text-[#b8b2a9] hover:border-line',
                  sizeError && !size && 'border-danger/60',
                )}
              >
                {s}
                {st !== 'ok' && (
                  <span aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_calc(50%-0.5px),#d8d1c7_50%,transparent_calc(50%+0.5px))]" />
                )}
              </button>
            );
          })}
        </div>
        {sizeError && <p className="mt-2 text-[13px] text-danger" role="alert">{sizeError}</p>}
      </fieldset>
      <SizeGuideModal open={guide} onClose={() => setGuide(false)} />
    </div>
  );
}
