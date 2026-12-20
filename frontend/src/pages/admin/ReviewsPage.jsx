import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Eye, EyeOff, MessageSquareText, RotateCcw, ShieldCheck, Star, X } from 'lucide-react';
import { useAsync, useDebounce, useDocumentTitle } from '@/hooks/useAsync';
import { reviewService } from '@/services/reviewService';
import { useToast } from '@/context/ToastContext';
import { formatDate, formatDateTime, handleImageError, resolveImage } from '@/utils/format';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import Button, { IconButton } from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import SearchInput from '@/components/ui/SearchInput';
import Pagination from '@/components/ui/Pagination';
import KpiCard from '@/components/ui/KpiCard';
import { StatusBadge } from '@/components/ui/Badge';
import { RatingStars } from '@/components/ui/RatingStars';
import Modal, { ConfirmDialog } from '@/components/ui/Modal';
import DateRangeFilter from '@/components/admin/DateRangeFilter';
export default function AdminReviewsPage() {
  useDocumentTitle('Quản lý đánh giá');
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [productId, setProductId] = useState('');
  const [rating, setRating] = useState('');
  const [status, setStatus] = useState('');
  const [range, setRange] = useState({ preset: 'custom' });
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(
    (signal) => reviewService.adminList({ q: dq, productId, rating: rating ? Number(rating) : undefined, status, from: range.from, to: range.to, page }, signal),
    [dq, productId, rating, status, range.from, range.to, page],
  );
  useEffect(() => {
    if (data?.page && page > Math.max(1, data.page.totalPages)) setPage(Math.max(1, data.page.totalPages));
  }, [data?.page, page]);
  const [viewing, setViewing] = useState(null);
  const [moderating, setModerating] = useState(null);
  const [busy, setBusy] = useState(false);
  const s = data?.summary;
  const filtered = !!(q || productId || rating || status || range.from || range.to);

  const moderate = async () => {
    if (!moderating) return;
    setBusy(true);
    const hide = moderating.status === 'VISIBLE';
    try {
      await reviewService.setStatus(moderating._id, hide ? 'HIDDEN' : 'VISIBLE');
      toast.success(hide ? 'Đã ẩn đánh giá' : 'Đã khôi phục đánh giá', hide ? 'Đánh giá không còn hiển thị và không tính vào điểm trung bình.' : 'Đánh giá đã hiển thị trở lại trên trang sản phẩm.');
      setModerating(null);
      setViewing(null);
    } catch (e) {
      toast.error('Thao tác thất bại', e.message);
    } finally {
      setBusy(false);
      reload();
    }
  };

  const columns = [
    {
      key: 'product',
      header: 'Sản phẩm',
      render: (r) => (
        <div className="flex items-center gap-3">
          <img onError={handleImageError} src={resolveImage(r.productImage)} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-cream object-cover" />
          <span className="line-clamp-2 max-w-[180px] text-[13px] font-semibold">{r.productName}</span>
        </div>
      ),
    },
    { key: 'customer', header: 'Khách hàng', render: (r) => <span className="text-[13px]">{r.customerName}</span> },
    { key: 'rating', header: 'Đánh giá', render: (r) => <RatingStars value={r.rating} size={13} /> },
    { key: 'comment', header: 'Nội dung', render: (r) => <p className="line-clamp-2 max-w-[280px] text-[13px] text-ink/80">{r.comment}</p> },
    { key: 'order', header: 'Mã đơn', render: (r) => <Link to={`/admin/orders/${r.orderId}`} className="font-mono text-xs font-semibold text-primary hover:underline">{r.orderCode}</Link> },
    { key: 'date', header: 'Ngày', render: (r) => <span className="text-[13px] whitespace-nowrap text-muted">{formatDate(r.createdAt)}</span> },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge type="review" value={r.status} size="sm" /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-0.5">
          <IconButton size="sm" label="Xem đầy đủ" icon={<Eye size={15} />} onClick={() => setViewing(r)} />
          {r.status === 'VISIBLE' && <IconButton size="sm" label="Ẩn đánh giá" icon={<EyeOff size={15} />} className="hover:bg-warning-soft! hover:text-warning" onClick={() => setModerating(r)} />}
          {r.status === 'HIDDEN' && <IconButton size="sm" label="Khôi phục đánh giá" icon={<RotateCcw size={15} />} className="hover:text-success" onClick={() => setModerating(r)} />}
        </div>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader icon={MessageSquareText} title="Quản lý đánh giá" description="Kiểm duyệt đánh giá của khách hàng. Quản trị viên chỉ có thể ẩn hoặc khôi phục, không chỉnh sửa nội dung." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard loading={!s} label="Tổng đánh giá" value={s?.total} icon={<MessageSquareText size={20} />} tone="mint" hint={s && `${s.deleted} đã bị khách xóa`} />
        <KpiCard loading={!s} label="Đang hiển thị" value={s?.visible} icon={<ShieldCheck size={20} />} tone="sage" onClick={() => { setStatus('VISIBLE'); setPage(1); }} active={status === 'VISIBLE'} />
        <KpiCard loading={!s} label="Đã ẩn" value={s?.hidden} icon={<EyeOff size={20} />} tone="warning" onClick={() => { setStatus('HIDDEN'); setPage(1); }} active={status === 'HIDDEN'} />
        <KpiCard loading={!s} label="Điểm trung bình" value={s ? `${s.average.toFixed(1)} / 5` : ''} icon={<Star size={20} />} tone="beige" hint="Chỉ tính đánh giá hiển thị" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Tìm đánh giá…" compact className="flex-1" />
        <select aria-label="Lọc sản phẩm" className="input input-sm w-full bg-white sm:w-64" value={productId} onChange={(e) => { setProductId(e.target.value); setPage(1); }}>
          <option value="">Tất cả sản phẩm</option>
          {data?.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Lọc số sao" className="input input-sm w-[150px] bg-white" value={rating} onChange={(e) => { setRating(e.target.value); setPage(1); }}>
          <option value="">Tất cả số sao</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} sao</option>)}
        </select>
        <select aria-label="Lọc trạng thái" className="input input-sm w-[170px] bg-white" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Tất cả trạng thái</option>
          <option value="VISIBLE">Hiển thị</option>
          <option value="HIDDEN">Đã ẩn</option>
          <option value="DELETED">Đã xóa</option>
        </select>
        <DateRangeFilter presets={false} {...range} onChange={(v) => { setRange(v); setPage(1); }} />
        {filtered && (
          <button onClick={() => { setQ(''); setProductId(''); setRating(''); setStatus(''); setRange({ preset: 'custom' }); setPage(1); }} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
            <X size={13} /> Xóa bộ lọc
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={data?.page.content}
        rowKey={(r) => r._id}
        loading={loading}
        error={error}
        onRetry={reload}
        minWidth={1100}
        rowClassName={(r) => (r.status !== 'VISIBLE' ? 'bg-[#fbfaf8]' : undefined)}
        empty={{ title: 'Không có đánh giá phù hợp' }}
        footer={data && <Pagination page={data.page.page} totalPages={data.page.totalPages} totalElements={data.page.totalElements} size={data.page.size} unit="đánh giá" onChange={setPage} />}
      />

      {viewing && (
        <Modal
          open
          onClose={() => setViewing(null)}
          title="Chi tiết đánh giá"
          footer={
            viewing.status !== 'DELETED' && (
              <Button variant={viewing.status === 'VISIBLE' ? 'danger-soft' : 'primary'} icon={viewing.status === 'VISIBLE' ? <EyeOff size={15} /> : <RotateCcw size={15} />} onClick={() => setModerating(viewing)}>
                {viewing.status === 'VISIBLE' ? 'Ẩn đánh giá' : 'Khôi phục đánh giá'}
              </Button>
            )
          }
        >
          <div className="flex items-center gap-3 rounded-xl bg-cream p-3">
            <img onError={handleImageError} src={resolveImage(viewing.productImage)} alt="" className="h-14 w-14 rounded-lg object-cover" />
            <div className="min-w-0">
              <p className="line-clamp-1 text-sm font-semibold">{viewing.productName}</p>
              <p className="text-xs text-muted">Đơn {viewing.orderCode}</p>
            </div>
            <span className="ml-auto"><StatusBadge type="review" value={viewing.status} size="sm" /></span>
          </div>
          <div className="mt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{viewing.customerName}</p>

              </div>
              <RatingStars value={viewing.rating} size={16} />
            </div>
            <blockquote className="rounded-xl border border-line bg-white p-4 text-[15px] leading-relaxed">{viewing.comment}</blockquote>
            <p className="text-xs text-muted">Gửi lúc {formatDateTime(viewing.createdAt)}{viewing.updatedAt !== viewing.createdAt && ` · Cập nhật ${formatDateTime(viewing.updatedAt)}`}</p>
            <p className="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">Quản trị viên không thể sửa số sao hoặc nội dung đánh giá gốc của khách hàng.</p>
          </div>
        </Modal>
      )}
      <ConfirmDialog
        open={!!moderating}
        onClose={() => setModerating(null)}
        onConfirm={moderate}
        loading={busy}
        tone={moderating?.status === 'VISIBLE' ? 'danger' : 'primary'}
        title={moderating?.status === 'VISIBLE' ? 'Ẩn đánh giá này?' : 'Khôi phục đánh giá này?'}
        message={moderating?.status === 'VISIBLE' ? 'Đánh giá sẽ bị ẩn khỏi trang sản phẩm và không còn tính vào điểm đánh giá trung bình.' : 'Đánh giá sẽ hiển thị công khai trở lại và được tính vào điểm trung bình.'}
        confirmLabel={moderating?.status === 'VISIBLE' ? 'Ẩn đánh giá' : 'Khôi phục'}
      />
    </div>
  );
}
