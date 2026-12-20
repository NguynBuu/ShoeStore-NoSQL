import { CalendarRange } from 'lucide-react';
import { toDateInput } from '@/utils/format';

export const RANGE_PRESETS = [
  { id: '7d', label: '7 ngày qua', days: 7 },
  { id: '30d', label: '30 ngày qua', days: 30 },
  { id: '90d', label: '3 tháng qua', days: 90 },
  { id: '180d', label: '6 tháng qua', days: 180 },
  { id: '365d', label: '12 tháng qua', days: 365 },
  { id: 'all', label: 'Toàn thời gian', days: 0 },
  { id: 'custom', label: 'Tùy chọn…', days: -1 },
];

export function rangeFromPreset(id) {
  const p = RANGE_PRESETS.find((x) => x.id === id);
  if (!p || p.days <= 0) return {};
  const to = new Date();
  const from = new Date(Date.now() - (p.days - 1) * 86_400_000);
  return { from: toDateInput(from), to: toDateInput(to) };
}
export default function DateRangeFilter({ preset, from, to, onChange, presets = true, allowAll = true }) {
  const custom = !presets || preset === 'custom';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {presets && (
        <div className="relative">
          <CalendarRange size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <select
            aria-label="Khoảng thời gian"
            className="input input-sm w-auto bg-white pl-9"
            value={preset}
            onChange={(e) => {
              const id = e.target.value;
              onChange({ preset: id, ...(id === 'custom' ? { from, to } : rangeFromPreset(id)) });
            }}
          >
            {RANGE_PRESETS.filter((p) => allowAll || p.id !== 'all').map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {custom && (
        <div className="flex items-center gap-1.5">
          <input type="date" aria-label="Từ ngày" className="input input-sm w-[150px] bg-white" value={from ?? ''} max={to} onChange={(e) => onChange({ preset, from: e.target.value || undefined, to })} />
          <span className="text-muted">–</span>
          <input type="date" aria-label="Đến ngày" className="input input-sm w-[150px] bg-white" value={to ?? ''} min={from} onChange={(e) => onChange({ preset, from, to: e.target.value || undefined })} />
        </div>
      )}
    </div>
  );
}
