import { Search, X } from 'lucide-react';
import { cn } from '@/utils/format';
export default function SearchInput({ value, onChange, placeholder = 'Tìm kiếm…', className, compact, label, autoFocus }) {
  return (
    <div className={cn('relative', className)}>
      <Search size={compact ? 16 : 18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        className={cn('input pr-10 pl-10 [&::-webkit-search-cancel-button]:hidden', compact && 'input-sm')}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:bg-cream hover:text-ink"
          aria-label="Xóa từ khóa"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
