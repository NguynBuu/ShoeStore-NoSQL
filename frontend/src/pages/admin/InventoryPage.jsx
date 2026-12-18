import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Minus, PackageOpen, PencilLine, Plus, Warehouse, X } from 'lucide-react';
import { LOW_STOCK_THRESHOLD } from '@/constants';
import { useAsync, useDebounce, useDocumentTitle } from '@/hooks/useAsync';
import { productService } from '@/services/productService.mock';
import { categoryService } from '@/services/categoryService.mock';
import { useToast } from '@/context/ToastContext';
import { cn, formatNumber, resolveImage } from '@/utils/format';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import SearchInput from '@/components/ui/SearchInput';
import Pagination from '@/components/ui/Pagination';
import Tabs from '@/components/ui/Tabs';
import Badge, { StatusBadge, StockBadge } from '@/components/ui/Badge';
import ColorSwatch from '@/components/ui/ColorSwatch';
import Modal from '@/components/ui/Modal';
import { Switch, TextField } from '@/components/ui/Field';

function StockModal({ row, onClose }) {
  const toast = useToast();
  const [value, setValue] = useState(String(row.stock));
  const [active, setActive] = useState(row.status === 'ACTIVE');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const n = Number(value);
  const adjust = (d) => {
    setValue(String(Math.max(0, (Number.isFinite(n) ? n : 0) + d)));
    setError('');
  };
  const save = async () => {
    if (value.trim() === '' || !Number.isInteger(n) || n < 0) return setError('Tồn kho phải là số nguyên không âm');
    setSaving(true);
    try {
      await productService.updateVariant(row.productId, row.sku, { stock: n, status: active ? 'ACTIVE' : 'INACTIVE' });
      toast.success('Đã cập nhật tồn kho', `${row.sku}: ${row.stock} → ${n}`);
      onClose();
    } catch (e) {
      toast.error('Không thể cập nhật', e.message);
      setSaving(false);
    }
  };
  const diff = Number.isInteger(n) ? n - row.stock : 0;
  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title="Cập nhật tồn kho"
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Hủy</Button>
          <Button onClick={save} loading={saving}>Lưu tồn kho</Button>
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-xl bg-cream p-3">
        <img src={resolveImage(row.image)} alt="" className="h-14 w-14 rounded-lg object-cover" />
        <div className="min-w-0">
          <p className="line-clamp-1 text-sm font-semibold">{row.productName}</p>
          <p className="flex items-center gap-1.5 text-xs text-muted"><ColorSwatch color={row.color} size={11} /> {row.color} · Size {row.size}</p>
          <p className="font-mono text-xs text-muted">{row.sku}</p>
        </div>
      </div>
      <div className="mt-5 space-y-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">Tồn kho hiện tại</span>
          <span className="text-lg font-bold tabular-nums">{row.stock}</span>
        </div>
        <TextField
          label="Số lượng tồn kho mới"
          inputMode="numeric"
          value={value}
          onChange={(e) => { setValue(e.target.value.replace(/[^\d-]/g, '')); setError(''); }}
          error={error}
          inputClassName="text-center text-lg font-semibold tabular-nums"
          hint={diff !== 0 && !error ? (diff > 0 ? `Nhập thêm ${diff} sản phẩm` : `Giảm ${Math.abs(diff)} sản phẩm`) : 'Không cho phép tồn kho âm.'}
        />
        <div className="grid grid-cols-4 gap-2">
          {[-10, -1, 1, 10].map((d) => (
            <Button key={d} size="sm" variant="soft" onClick={() => adjust(d)} icon={d < 0 ? <Minus size={13} /> : <Plus size={13} />}>
              {Math.abs(d)}
            </Button>
          ))}
        </div>
        <div className="border-t border-line-soft pt-4">
          <Switch checked={active} onChange={setActive} label="Biến thể đang hoạt động" description="Biến thể ngừng bán sẽ bị vô hiệu hóa trên trang sản phẩm." />
        </div>
      </div>
    </Modal>
  );
}

export default function InventoryPage() {
  useDocumentTitle('Quản lý tồn kho');
  const [params, setParams] = useSearchParams();
  const productId = params.get('product') ?? '';
  const [filter, setFilter] = useState(params.get('filter') || 'all');
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const { data, loading, error, reload } = useAsync(() => productService.inventory({ q: dq, filter, categoryId, productId, page }), [dq, filter, categoryId, productId, page]);
  const categories = useAsync(() => categoryService.adminAll(), []);
  const productName = productId ? data?.page.content[0]?.productName : undefined;

  useEffect(() => setPage(1), [dq, filter, categoryId, productId]);

  const columns = [
    {
      key: 'product',
      header: 'Sản phẩm',
      render: (r) => (
        <div className="flex items-center gap-3">
          <img src={resolveImage(r.image)} alt="" className="h-11 w-11 shrink-0 rounded-lg bg-cream object-cover" />
          <div className="min-w-0">
            <p className="line-clamp-1 font-semibold">{r.productName}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              {r.categoryName}
              {r.productStatus !== 'ACTIVE' && <Badge size="sm">SP ngừng bán</Badge>}
            </p>
          </div>
        </div>
      ),
    },
    { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono text-xs">{r.sku}</span> },
    { key: 'size', header: 'Size', align: 'center', render: (r) => <span className="font-semibold">{r.size}</span> },
    { key: 'color', header: 'Màu', render: (r) => <span className="inline-flex items-center gap-1.5 text-[13px]"><ColorSwatch color={r.color} size={13} />{r.color}</span> },
    {
      key: 'stock',
      header: 'Tồn kho',
      align: 'center',
      render: (r) => <span className={cn('text-base font-bold tabular-nums', r.stock === 0 ? 'text-danger' : r.stock <= LOW_STOCK_THRESHOLD ? 'text-warning' : 'text-ink')}>{r.stock}</span>,
    },
    { key: 'avail', header: 'Tình trạng', render: (r) => <StockBadge stock={r.stock} size="sm" /> },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge type="variant" value={r.status} size="sm" /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <Button size="sm" variant="outline" icon={<PencilLine size={14} />} onClick={() => setEditing(r)}>
          Cập nhật
        </Button>
      ),
    },
  ];

  const c = data?.counts;
  return (
    <div>
      <AdminPageHeader icon={Warehouse} title="Quản lý tồn kho" description={`Quản lý tồn kho theo từng biến thể size – màu. Ngưỡng sắp hết hàng: ≤ ${LOW_STOCK_THRESHOLD} sản phẩm.`} actions={data && <Badge tone="mint">Tổng {formatNumber(data.totalUnits)} sản phẩm khả dụng</Badge>} />

      <Tabs
        variant="pill"
        value={filter}
        onChange={(v) => setFilter(v)}
        label="Lọc tồn kho"
        className="mb-4"
        tabs={[
          { id: 'all', label: 'Tất cả biến thể', count: c?.all },
          { id: 'in', label: 'Còn hàng', count: c?.in },
          { id: 'low', label: 'Sắp hết', count: c?.low },
          { id: 'out', label: 'Hết hàng', count: c?.out },
          { id: 'inactive', label: 'Ngừng bán', count: c?.inactive },
        ]}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Tìm theo tên sản phẩm hoặc SKU…" compact className="flex-1" />
        <select aria-label="Lọc danh mục" className="input input-sm w-full bg-white sm:w-56" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Tất cả danh mục</option>
          {categories.data?.map((cat) => (
            <option key={cat._id} value={cat._id}>{cat.name}</option>
          ))}
        </select>
      </div>
      {productId && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Đang xem biến thể của:</span>
          <span className="inline-flex items-center gap-2 rounded-full bg-mint py-1 pr-1.5 pl-3 font-semibold text-primary">
            {productName ?? 'Sản phẩm'}
            <button onClick={() => { params.delete('product'); setParams(params); }} className="rounded-full p-0.5 hover:bg-white/60" aria-label="Bỏ lọc sản phẩm"><X size={14} /></button>
          </span>
          <Link to={`/admin/products/${productId}/edit#variants`} className="font-semibold text-primary hover:underline">Thêm/sửa biến thể trong form sản phẩm</Link>
        </div>
      )}
      <DataTable
        columns={columns}
        rows={data?.page.content}
        rowKey={(r) => r.sku}
        loading={loading}
        error={error}
        onRetry={reload}
        minWidth={900}
        rowClassName={(r) => (r.status === 'INACTIVE' ? 'bg-[#fbfaf8] text-muted' : undefined)}
        empty={{ title: 'Không có biến thể phù hợp', icon: <PackageOpen size={26} strokeWidth={1.6} /> }}
        footer={data && <Pagination page={data.page.page} totalPages={data.page.totalPages} totalElements={data.page.totalElements} size={data.page.size} unit="biến thể" onChange={setPage} />}
      />
      {editing && <StockModal row={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
