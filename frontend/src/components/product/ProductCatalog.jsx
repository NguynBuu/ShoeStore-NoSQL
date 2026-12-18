import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router';
import { SearchX, SlidersHorizontal, X } from 'lucide-react';
import { GENDER_LABEL } from '@/constants';
import { useAsync } from '@/hooks/useAsync';
import { productService } from '@/services/productService';
import { formatVND } from '@/utils/format';
import ProductFilters from './ProductFilters';
import { ProductGrid } from './ProductCard';
import SearchInput from '@/components/ui/SearchInput';
import Pagination from '@/components/ui/Pagination';
import Button from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/States';

const PAGE_SIZE = 9;
const list = (v) => (v ? v.split(',').filter(Boolean) : []);

function useCatalogParams() {
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => {
    const filters = {
      categories: list(params.get('cat')),
      brands: list(params.get('brand')),
      genders: list(params.get('gender')),
      sizes: list(params.get('size')).map(Number),
      colors: list(params.get('color')),
      minPrice: params.get('min') ? Number(params.get('min')) : undefined,
      maxPrice: params.get('max') ? Number(params.get('max')) : undefined,
      inStock: params.get('inStock') === '1',
    };
    return {
      filters,
      q: params.get('q') ?? '',
      sort: params.get('sort') || 'newest',
      page: Math.max(1, Number.isSafeInteger(Number(params.get('page'))) ? Number(params.get('page')) || 1 : 1),
    };
  }, [params]);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    const set = (k, v) => (v ? next.set(k, v) : next.delete(k));
    if ('categories' in patch) set('cat', patch.categories?.join(','));
    if ('brands' in patch) set('brand', patch.brands?.join(','));
    if ('genders' in patch) set('gender', patch.genders?.join(','));
    if ('sizes' in patch) set('size', patch.sizes?.join(','));
    if ('colors' in patch) set('color', patch.colors?.join(','));
    if ('minPrice' in patch) set('min', patch.minPrice != null ? String(patch.minPrice) : undefined);
    if ('maxPrice' in patch) set('max', patch.maxPrice != null ? String(patch.maxPrice) : undefined);
    if ('inStock' in patch) set('inStock', patch.inStock ? '1' : undefined);
    if ('q' in patch) set('q', patch.q?.trim() || undefined);
    if ('sort' in patch) set('sort', patch.sort === 'newest' ? undefined : patch.sort);
    set('page', patch.page && patch.page > 1 ? String(patch.page) : undefined);
    setParams(next, { preventScrollReset: true });
  };

  const reset = () => {
    const next = new URLSearchParams();
    if (params.get('q')) next.set('q', params.get('q'));
    setParams(next);
  };
  return { ...state, update, reset };
}

export default function ProductCatalog({ categoryId }) {
  const { filters, q, sort, page, update, reset } = useCatalogParams();
  const [search, setSearch] = useState(q);
  const timer = useRef();
  const updateRef = useRef(update);
  updateRef.current = update;
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    setSearch(q);
    return () => clearTimeout(timer.current);
  }, [q]);
  const changeSearch = (value) => {
    setSearch(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => updateRef.current({ q: value }), 350);
  };
  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawer]);

  const query = { ...filters, q, sort, page, size: PAGE_SIZE, categoryId, categories: categoryId ? [] : filters.categories };
  const result = useAsync((signal) => productService.list(query, signal), [query]);
  const facets = useAsync((signal) => categoryId ? productService.facets(categoryId, signal) : productService.filterOptions(signal), [categoryId]);
  const categories = facets.data?.categories;

  const chips = [
    ...(categoryId ? [] : filters.categories).map((id) => ({
      key: `c${id}`,
      label: categories?.find((c) => c._id === id)?.name ?? 'Danh mục',
      remove: () => update({ categories: filters.categories.filter((x) => x !== id) }),
    })),
    ...filters.brands.map((b) => ({ key: `b${b}`, label: b, remove: () => update({ brands: filters.brands.filter((x) => x !== b) }) })),
    ...filters.genders.map((g) => ({ key: `g${g}`, label: GENDER_LABEL[g], remove: () => update({ genders: filters.genders.filter((x) => x !== g) }) })),
    ...filters.sizes.map((s) => ({ key: `s${s}`, label: `Size ${s}`, remove: () => update({ sizes: filters.sizes.filter((x) => x !== s) }) })),
    ...filters.colors.map((c) => ({ key: `co${c}`, label: c, remove: () => update({ colors: filters.colors.filter((x) => x !== c) }) })),
    ...(filters.minPrice != null || filters.maxPrice != null
      ? [
          {
            key: 'price',
            label: `${filters.minPrice != null ? formatVND(filters.minPrice) : '0 ₫'} – ${filters.maxPrice != null ? formatVND(filters.maxPrice) : '∞'}`,
            remove: () => update({ minPrice: undefined, maxPrice: undefined }),
          },
        ]
      : []),
    ...(filters.inStock ? [{ key: 'stock', label: 'Còn hàng', remove: () => update({ inStock: false }) }] : []),
  ];

  const filterPanel = facets.error ? <ErrorState message={facets.error.message} onRetry={facets.reload} /> : facets.loading ? <p className="p-4 text-sm text-muted">Đang tải bộ lọc…</p> : (
    <ProductFilters
      value={filters}
      onChange={(patch) => update(patch)}
      onReset={reset}
      facets={facets.data}
      categories={categoryId ? undefined : categories}
      activeCount={chips.length}
    />
  );

  const data = result.data;
  useEffect(() => {
    if (data && data.page > Math.max(1, data.totalPages)) updateRef.current({ page: Math.max(1, data.totalPages) });
  }, [data]);
  const goPage = (p) => {
    update({ page: p });
    document.getElementById('catalog-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div id="catalog-top" className="grid scroll-mt-28 gap-6 lg:grid-cols-[260px_1fr]">
      <aside className="hidden lg:block">
        <div className="card scrollbar-thin sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto p-5">{filterPanel}</div>
      </aside>

      <div className="min-w-0">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput value={search} onChange={changeSearch} placeholder="Tìm theo tên, thương hiệu…" className="flex-1" label="Tìm kiếm sản phẩm" />
          <div className="flex gap-2">
            <Button variant="outline" className="lg:hidden" icon={<SlidersHorizontal size={16} />} onClick={() => setDrawer(true)}>
              Bộ lọc{chips.length ? ` (${chips.length})` : ''}
            </Button>
            <label className="sr-only" htmlFor="sort">
              Sắp xếp
            </label>
            <select id="sort" value={sort} onChange={(e) => update({ sort: e.target.value })} className="input w-full sm:w-[200px]">
              <option value="newest">Mới nhất</option>
              <option value="price-asc">Giá: thấp đến cao</option>
              <option value="price-desc">Giá: cao đến thấp</option>
            </select>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center gap-2">
          <p className="mr-2 text-sm text-muted" aria-live="polite">
            {result.error ? 'Không thể tải kết quả' : result.loading ? 'Đang tải…' : <><span className="font-semibold text-ink">{data?.totalElements ?? 0}</span> sản phẩm{q && <> cho “<span className="font-semibold text-ink">{q}</span>”</>}</>}
          </p>
          {chips.map((c) => (
            <button key={c.key} onClick={c.remove} className="inline-flex items-center gap-1.5 rounded-full bg-mint/70 py-1 pr-2 pl-3 text-[13px] font-medium text-primary transition hover:bg-mint" aria-label={`Bỏ lọc ${c.label}`}>
              {c.label} <X size={13} />
            </button>
          ))}
          {chips.length > 1 && (
            <button onClick={reset} className="text-[13px] font-semibold text-muted underline-offset-4 hover:text-primary hover:underline">
              Xóa tất cả
            </button>
          )}
        </div>

        {result.error ? (
          <div className="card">
            <ErrorState message={result.error.message} onRetry={result.reload} />
          </div>
        ) : !result.loading && data && data.totalElements === 0 ? (
          <div className="card">
            <EmptyState
              icon={<SearchX size={26} strokeWidth={1.6} />}
              title="Không tìm thấy sản phẩm phù hợp"
              description="Hãy thử bỏ bớt bộ lọc, đổi từ khóa hoặc chọn khoảng giá khác. Lưu ý: size và màu phải cùng thuộc một phân loại còn bán."
              action={
                <>
                  <Button variant="outline" onClick={() => changeSearch('')} disabled={!q}>
                    Xóa từ khóa
                  </Button>
                  <Button onClick={reset} disabled={!chips.length}>
                    Đặt lại bộ lọc
                  </Button>
                </>
              }
            />
          </div>
        ) : (
          <>
            <ProductGrid products={data?.content} loading={result.loading} columns={3} skeletons={PAGE_SIZE} />
            {data && (
              <Pagination className="mt-8" page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} size={data.size} unit="sản phẩm" onChange={goPage} />
            )}
          </>
        )}
      </div>

      {drawer && createPortal(
        <div className="fixed inset-0 z-[85] lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-[#1f2a26]/40" onClick={() => setDrawer(false)} aria-hidden />
          <div className="absolute inset-y-0 right-0 flex w-[90%] max-w-[380px] animate-slide-right flex-col bg-white shadow-lift" role="dialog" aria-modal="true" aria-label="Bộ lọc sản phẩm">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <span className="font-semibold">Lọc sản phẩm</span>
              <button onClick={() => setDrawer(false)} className="rounded-full p-2 hover:bg-cream" aria-label="Đóng bộ lọc">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-3">{filterPanel}</div>
            <div className="border-t border-line p-4">
              <Button block onClick={() => setDrawer(false)}>
                Xem {data?.totalElements ?? '—'} sản phẩm
              </Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
