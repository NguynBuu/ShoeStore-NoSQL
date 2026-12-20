import { useEffect, useId, useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { GENDER_LABEL, PRICE_RANGES } from '@/constants';
import { cn, formatVND } from '@/utils/format';
import { Checkbox, Switch } from '@/components/ui/Field';
import ColorSwatch from '@/components/ui/ColorSwatch';
import Button from '@/components/ui/Button';
function Section({ title, children, defaultOpen = true, badge }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-line-soft py-4 last:border-0">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-2 text-left" aria-expanded={open}>
        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
          {title}
          {!!badge && <span className="rounded-full bg-mint px-1.5 text-[11px] text-primary tabular-nums">{badge}</span>}
        </span>
        <ChevronDown size={16} className={cn('text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="mt-3 animate-fade-in">{children}</div>}
    </div>
  );
}

function toggle(list, v) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}
export default function ProductFilters({ value, onChange, onReset, facets, categories, activeCount }) {
  const priceGroup = useId();
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [min, setMin] = useState(value.minPrice?.toString() ?? '');
  const [max, setMax] = useState(value.maxPrice?.toString() ?? '');
  const [priceError, setPriceError] = useState('');
  useEffect(() => {
    setMin(value.minPrice?.toString() ?? '');
    setMax(value.maxPrice?.toString() ?? '');
  }, [value.minPrice, value.maxPrice]);

  const brands = facets?.brands ?? [];
  const visibleBrands = showAllBrands ? brands : brands.slice(0, 6);
  const activePreset = PRICE_RANGES.find((r) => (r.min || 0) === (value.minPrice ?? 0) && r.max === value.maxPrice);

  const applyPrice = () => {
    const lo = min ? Number(min) : undefined;
    const hi = max ? Number(max) : undefined;
    if ((lo != null && (!Number.isSafeInteger(lo) || lo < 0)) || (hi != null && (!Number.isSafeInteger(hi) || hi < 0))) return setPriceError('Giá không hợp lệ');
    if (lo != null && hi != null && lo > hi) return setPriceError('Giá tối thiểu phải nhỏ hơn giá tối đa');
    setPriceError('');
    onChange({ minPrice: lo, maxPrice: hi });
  };

  return (
    <div>
      <div className="flex items-center justify-between pb-2">
        <h2 className="text-base font-semibold text-ink">Bộ lọc</h2>
        <button
          type="button"
          onClick={onReset}
          disabled={!activeCount}
          className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[13px] font-semibold text-primary transition hover:bg-mint disabled:pointer-events-none disabled:text-muted disabled:opacity-60"
        >
          <RotateCcw size={13} /> Đặt lại{activeCount ? ` (${activeCount})` : ''}
        </button>
      </div>

      <div className="py-3">
        <Switch checked={value.inStock} onChange={(v) => onChange({ inStock: v })} label="Chỉ hiện còn hàng" size="sm" />
      </div>

      {categories && (
        <Section title="Danh mục" badge={value.categories.length}>
          <div className="space-y-0.5">
            {categories.map((c) => (
              <Checkbox
                key={c._id}
                checked={value.categories.includes(c._id)}
                onChange={() => onChange({ categories: toggle(value.categories, c._id) })}
                label={c.name}
                count={c.productCount}
              />
            ))}
          </div>
        </Section>
      )}

      <Section title="Thương hiệu" badge={value.brands.length}>
        <div className="space-y-0.5">
          {visibleBrands.map((b) => (
            <Checkbox key={b.name} checked={value.brands.includes(b.name)} onChange={() => onChange({ brands: toggle(value.brands, b.name) })} label={b.name} count={b.count} />
          ))}
        </div>
        {brands.length > 6 && (
          <button type="button" onClick={() => setShowAllBrands((s) => !s)} className="mt-2 text-[13px] font-semibold text-primary hover:underline">
            {showAllBrands ? 'Thu gọn' : `Xem thêm ${brands.length - 6} thương hiệu`}
          </button>
        )}
      </Section>

      <Section title="Giới tính" badge={value.genders.length}>
        <div className="flex flex-wrap gap-2">
          {(facets?.genders ?? []).map((g) => {
            const on = value.genders.includes(g);
            return (
              <button
                key={g}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ genders: toggle(value.genders, g) })}
                className={cn('rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition', on ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink hover:border-primary')}
              >
                {GENDER_LABEL[g]}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Size (EU)" badge={value.sizes.length}>
        <div className="grid grid-cols-5 gap-1.5">
          {(facets?.sizes ?? []).map((s) => {
            const on = value.sizes.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ sizes: toggle(value.sizes, s) })}
                className={cn('h-9 rounded-lg border text-[13px] font-semibold tabular-nums transition', on ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink hover:border-primary')}
              >
                {s}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Màu sắc" badge={value.colors.length}>
        <div className="grid grid-cols-2 gap-1.5">
          {(facets?.colors ?? []).map((c) => {
            const on = value.colors.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ colors: toggle(value.colors, c) })}
                className={cn('flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[13px] transition', on ? 'border-primary bg-mint/60 font-semibold text-primary' : 'border-transparent text-ink hover:border-line hover:bg-cream')}
              >
                <ColorSwatch color={c} size={16} />
                <span className="truncate">{c}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Khoảng giá" badge={value.minPrice != null || value.maxPrice != null ? 1 : 0}>
        <div className="space-y-1.5">
          {PRICE_RANGES.map((r) => {
            const on = activePreset?.id === r.id;
            return (
              <label key={r.id} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm">
                <input
                  type="radio"
                  name={priceGroup}
                  className="h-4 w-4 accent-primary"
                  checked={on}
                  onChange={() => onChange({ minPrice: r.min || undefined, maxPrice: r.max })}
                />
                {r.label}
              </label>
            );
          })}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <input className="input input-sm" inputMode="numeric" placeholder="Từ" aria-label="Giá tối thiểu" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} />
          <span className="text-muted">–</span>
          <input className="input input-sm" inputMode="numeric" placeholder="Đến" aria-label="Giá tối đa" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} />
        </div>
        {priceError && <p className="mt-1.5 text-[13px] text-danger">{priceError}</p>}
        {(min || max) && !priceError && (
          <p className="mt-1.5 text-xs text-muted">
            {min ? formatVND(Number(min)) : '0 ₫'} – {max ? formatVND(Number(max)) : 'không giới hạn'}
          </p>
        )}
        <Button variant="soft" size="sm" block className="mt-2.5" onClick={applyPrice}>
          Áp dụng khoảng giá
        </Button>
      </Section>
    </div>
  );
}
