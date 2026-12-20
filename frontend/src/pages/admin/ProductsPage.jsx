import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Boxes, Eye, Layers, Package, PackageCheck, PackageX, PencilLine, Plus, Power, PowerOff, TriangleAlert } from 'lucide-react';
import { GENDER_LABEL, LOW_STOCK_THRESHOLD } from '@/constants';
import { useAsync, useDebounce, useDocumentTitle } from '@/hooks/useAsync';
import { productService } from '@/services/productService';
import { categoryService } from '@/services/categoryService';
import { useToast } from '@/context/ToastContext';
import { cn, formatDate, formatVND, handleImageError, resolveImage } from '@/utils/format';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import { IconButton, LinkButton } from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import SearchInput from '@/components/ui/SearchInput';
import Pagination from '@/components/ui/Pagination';
import KpiCard from '@/components/ui/KpiCard';
import Badge, { StatusBadge, StockBadge } from '@/components/ui/Badge';
import Modal, { ConfirmDialog } from '@/components/ui/Modal';
import ColorSwatch from '@/components/ui/ColorSwatch';
import { ErrorState, PageLoader } from '@/components/ui/States';
function ProductViewModal({ id, onClose }) {
  const { data, error, reload } = useAsync((signal) => productService.adminGet(id, signal), [id]);
  const p = data?.product;
  return (
    <Modal open onClose={onClose} size="xl" title={p?.name ?? 'Chi tiết sản phẩm'} description={p ? `${p.brand} · ${data?.categoryName} · ${GENDER_LABEL[p.gender]}` : undefined}
      footer={p && <LinkButton to={`/admin/products/${p._id}/edit`} icon={<PencilLine size={16} />}>Chỉnh sửa sản phẩm</LinkButton>}>
      {error ? <ErrorState message={error.message} onRetry={reload} /> : !p || !data ? (
        <PageLoader />
      ) : (
        <div className="grid gap-6 md:grid-cols-[260px_1fr]">
          <div className="space-y-3">
            <img onError={handleImageError} src={resolveImage(p.images?.[0])} alt="" className="aspect-square w-full rounded-card bg-cream object-cover" />
            {p.images?.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {p.images.slice(1).map((src) => (
                  <img key={src} src={resolveImage(src)} alt="" className="aspect-square rounded-lg bg-cream object-cover" />
                ))}
              </div>
            )}
            <dl className="space-y-2 rounded-card bg-cream p-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Giá bán</dt><dd className="font-bold text-primary">{formatVND(p.price)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Trạng thái</dt><dd><StatusBadge type="product" value={p.status} size="sm" /></dd></div>


              <div className="flex justify-between"><dt className="text-muted">Cập nhật</dt><dd>{formatDate(p.updatedAt)}</dd></div>
            </dl>
          </div>
          <div className="min-w-0 space-y-5">
            <p className="text-sm leading-relaxed text-ink/85">{p.description}</p>
            <div>
              <p className="mb-2 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Thuộc tính</p>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {Object.entries(p.attributes ?? {}).map(([k, v]) => (
                  <div key={k} className="border-b border-line-soft pb-2">
                    <dt className="text-xs text-muted">{k}</dt>
                    <dd className="font-medium">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Biến thể ({p.variants.length})</p>
              <div className="scrollbar-thin max-h-[260px] overflow-auto rounded-xl border border-line">
                <table className="table-base">
                  <thead><tr><th>SKU</th><th>Size</th><th>Màu</th><th className="text-right">Tồn</th><th>Trạng thái</th></tr></thead>
                  <tbody>
                    {p.variants.map((v) => (
                      <tr key={v.sku}>
                        <td className="font-mono text-xs">{v.sku}</td>
                        <td>{v.size}</td>
                        <td><span className="inline-flex items-center gap-1.5"><ColorSwatch color={v.color} size={12} />{v.color}</span></td>
                        <td className={cn('text-right font-semibold tabular-nums', v.stock === 0 ? 'text-danger' : v.stock <= LOW_STOCK_THRESHOLD ? 'text-warning' : '')}>{v.stock}</td>
                        <td><StatusBadge type="variant" value={v.status} size="sm" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function AdminProductsPage() {
  useDocumentTitle('Quản lý sản phẩm');
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [categoryId, setCategoryId] = useState('');
  const [brand, setBrand] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync((signal) => productService.adminList({ q: dq, categoryId, brand, status, page }, signal), [dq, categoryId, brand, status, page]);
  useEffect(() => {
    if (data?.page && page > Math.max(1, data?.page.totalPages)) setPage(Math.max(1, data?.page.totalPages));
  }, [data?.page, page]);
  const categories = useAsync((signal) => categoryService.adminAll(signal), []);
  const options = useAsync((signal) => productService.adminOptions(signal), []);
  const [viewing, setViewing] = useState(null);
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const s = options.data?.summary;

  const reset = (fn) => {
    fn();
    setPage(1);
  };

  const confirm = async () => {
    if (!action) return;
    setBusy(true);
    const { row } = action;
    try {
      await productService.setStatus(row._id, row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');
      toast.success(row.status === 'ACTIVE' ? 'Đã ngừng bán sản phẩm' : 'Đã mở bán sản phẩm', row.name);
      setAction(null);
    } catch (e) {
      toast.error('Thao tác thất bại', e.message);
    } finally {
      setBusy(false);
      reload();
      options.reload();
    }
  };

  const columns = [
    {
      key: 'product',
      header: 'Sản phẩm',
      render: (r) => (
        <div className="flex items-center gap-3">
          <img onError={handleImageError} src={resolveImage(r.image)} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-cream object-cover" />
          <div className="min-w-0">
            <button onClick={() => setViewing(r._id)} className="line-clamp-1 text-left font-semibold text-ink hover:text-primary">
              {r.name}
            </button>

          </div>
        </div>
      ),
    },
    { key: 'category', header: 'Danh mục', render: (r) => <span className="text-[13px]">{r.categoryName}</span> },
    { key: 'brand', header: 'Thương hiệu', render: (r) => <span className="text-[13px]">{r.brand}</span> },
    { key: 'price', header: 'Giá', align: 'right', render: (r) => <span className="font-semibold tabular-nums">{formatVND(r.price)}</span> },
    { key: 'variants', header: 'Biến thể', align: 'center', render: (r) => <span className="tabular-nums">{r.variantCount}</span> },
    {
      key: 'stock',
      header: 'Tồn kho',
      align: 'center',
      render: (r) => (
        <div className="flex flex-col items-center gap-1">
          <span className="font-semibold tabular-nums">{r.totalStock}</span>
          {r.totalStock === 0 ? <StockBadge stock={0} size="sm" /> : r.lowStock ? <Badge tone="warning" size="sm">Có biến thể sắp hết</Badge> : null}
        </div>
      ),
    },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge type="product" value={r.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-0.5">
          <IconButton size="sm" label="Xem chi tiết" icon={<Eye size={15} />} onClick={() => setViewing(r._id)} />
              <Link to={`/admin/products/${r._id}/edit`} className="btn btn-ghost btn-sm btn-icon" aria-label="Chỉnh sửa" title="Chỉnh sửa">
                <PencilLine size={15} />
              </Link>
              <Link to={`/admin/inventory?product=${r._id}`} className="btn btn-ghost btn-sm btn-icon" aria-label="Quản lý biến thể" title="Quản lý biến thể & tồn kho">
                <Layers size={15} />
              </Link>
              <IconButton size="sm" label={r.status === 'ACTIVE' ? 'Ngừng bán' : 'Mở bán'} icon={r.status === 'ACTIVE' ? <PowerOff size={15} /> : <Power size={15} />} onClick={() => setAction({ row: r })} />

        </div>
      ),
    },
  ];

  const dialog = action && {
      title: action.row.status === 'ACTIVE' ? `Ngừng bán “${action.row.name}”?` : `Mở bán “${action.row.name}”?`,
      message: action.row.status === 'ACTIVE' ? 'Sản phẩm sẽ bị ẩn khỏi cửa hàng và không thể thêm vào giỏ hàng hoặc đặt mua.' : 'Sản phẩm sẽ hiển thị trở lại trên cửa hàng (nếu danh mục đang hoạt động).',
      label: action.row.status === 'ACTIVE' ? 'Ngừng bán' : 'Mở bán',
      tone: action.row.status === 'ACTIVE' ? 'danger' : 'primary',
  };

  return (
    <div>
      <AdminPageHeader
        icon={Package}
        title="Quản lý sản phẩm"
        description="Quản lý thông tin, hình ảnh, thuộc tính và biến thể của sản phẩm."
        actions={
          <LinkButton to="/admin/products/new" icon={<Plus size={17} />}>
            Thêm sản phẩm
          </LinkButton>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiCard loading={!s} label="Tổng sản phẩm" value={s?.total} icon={<Boxes size={20} />} tone="mint" onClick={() => reset(() => setStatus(''))} active={status === ''} />
        <KpiCard loading={!s} label="Đang bán" value={s?.active} icon={<PackageCheck size={20} />} tone="sage" onClick={() => reset(() => setStatus('ACTIVE'))} active={status === 'ACTIVE'} />
        <KpiCard loading={!s} label="Ngừng bán" value={s?.inactive} icon={<PowerOff size={20} />} tone="neutral" onClick={() => reset(() => setStatus('INACTIVE'))} active={status === 'INACTIVE'} />
        <KpiCard loading={!s} label="Sắp hết hàng" value={s?.lowStock} icon={<TriangleAlert size={20} />} tone="warning" hint={`Biến thể ≤ ${LOW_STOCK_THRESHOLD} sản phẩm`} />
        <KpiCard loading={!s} label="Hết hàng" value={s?.outOfStock} icon={<PackageX size={20} />} tone="danger" hint="Tổng tồn kho = 0" />
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_200px_180px_180px]">
        <SearchInput value={q} onChange={(v) => reset(() => setQ(v))} placeholder="Tìm theo tên sản phẩm hoặc SKU…" compact className="sm:col-span-2 xl:col-span-1" />
        <select aria-label="Lọc danh mục" className="input input-sm bg-white" value={categoryId} onChange={(e) => reset(() => setCategoryId(e.target.value))}>
          <option value="">Tất cả danh mục</option>
          {categories.data?.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
        <select aria-label="Lọc thương hiệu" className="input input-sm bg-white" value={brand} onChange={(e) => reset(() => setBrand(e.target.value))}>
          <option value="">Tất cả thương hiệu</option>
          {options.data?.brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <select aria-label="Lọc trạng thái" className="input input-sm bg-white" value={status} onChange={(e) => reset(() => setStatus(e.target.value))}>
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang bán</option>
          <option value="INACTIVE">Ngừng bán</option>

        </select>
      </div>

      {(categories.error || options.error) && <ErrorState message={(categories.error || options.error).message} onRetry={() => { categories.reload(); options.reload(); }} />}
      <DataTable
        columns={columns}
        rows={data?.page.content}
        rowKey={(r) => r._id}
        loading={loading}
        error={error}
        onRetry={reload}
        minWidth={1000}
        rowClassName={(r) => (r.status !== 'ACTIVE' ? 'bg-[#fbfaf8]' : undefined)}
        empty={{ title: 'Không tìm thấy sản phẩm', description: 'Thử thay đổi từ khóa hoặc bộ lọc.' }}
        footer={data && <Pagination page={data.page.page} totalPages={data.page.totalPages} totalElements={data.page.totalElements} size={data.page.size} unit="sản phẩm" onChange={setPage} />}
      />

      {viewing && <ProductViewModal id={viewing} onClose={() => setViewing(null)} />}
      <ConfirmDialog open={!!action} onClose={() => setAction(null)} loading={busy} onConfirm={confirm} title={dialog?.title ?? ''} message={dialog?.message} confirmLabel={dialog?.label} tone={dialog?.tone} />
    </div>
  );
}
