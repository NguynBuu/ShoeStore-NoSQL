import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Eye, ShoppingCart, X } from 'lucide-react';
import { ORDER_STATUS, ORDER_STATUS_ORDER } from '@/constants';
import { useAsync, useDebounce, useDocumentTitle } from '@/hooks/useAsync';
import { orderService } from '@/services/orderService';
import { formatDateTime, formatVND } from '@/utils/format';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import DataTable from '@/components/ui/DataTable';
import SearchInput from '@/components/ui/SearchInput';
import Pagination from '@/components/ui/Pagination';
import Tabs from '@/components/ui/Tabs';
import { StatusBadge } from '@/components/ui/Badge';
import PaymentInfo from '@/components/order/PaymentInfo';
import DateRangeFilter from '@/components/admin/DateRangeFilter';
import OrderActions from '@/components/admin/OrderActions';
export default function AdminOrdersPage() {
  useDocumentTitle('Quản lý đơn hàng');
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [status, setStatus] = useState('');
  const [range, setRange] = useState({ preset: 'custom' });
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync((signal) => orderService.adminList({ q: dq, status, from: range.from, to: range.to, page }, signal), [dq, status, range.from, range.to, page]);
  useEffect(() => {
    if (data?.page && page > Math.max(1, data.page.totalPages)) setPage(Math.max(1, data.page.totalPages));
  }, [data?.page, page]);

  const columns = [
    {
      key: 'code',
      header: 'Mã đơn',
      render: (o) => (
        <Link to={`/admin/orders/${o._id}`} className="font-mono font-semibold text-primary hover:underline">
          {o.orderCode}
        </Link>
      ),
    },
    {
      key: 'customer',
      header: 'Khách hàng',
      render: (o) => (
        <div className="min-w-0">
          <p className="font-medium">{o.customerName}</p>
          <p className="truncate text-xs text-muted">{o.customerEmail}</p>
        </div>
      ),
    },
    { key: 'date', header: 'Ngày đặt', render: (o) => <span className="text-[13px] whitespace-nowrap text-muted">{formatDateTime(o.createdAt)}</span> },
    { key: 'qty', header: 'SL', align: 'center', render: (o) => <span className="tabular-nums">{o.itemCount}</span> },
    { key: 'total', header: 'Tổng tiền', align: 'right', render: (o) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatVND(o.totalAmount)}</span> },
    { key: 'payment', header: 'Thanh toán', render: (o) => <PaymentInfo order={o} compact /> },
    { key: 'status', header: 'Trạng thái', render: (o) => <StatusBadge type="order" value={o.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (o) => (
        <div className="flex items-center justify-end gap-1.5">
          <OrderActions order={o} compact onChanged={reload} />
          <Link to={`/admin/orders/${o._id}`} className="btn btn-ghost btn-sm btn-icon" aria-label="Xem chi tiết" title="Xem chi tiết">
            <Eye size={15} />
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader icon={ShoppingCart} title="Quản lý đơn hàng" description="Xác nhận, giao hàng, hoàn thành hoặc hủy đơn theo đúng quy trình: Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn thành." />
      <Tabs
        variant="pill"
        className="mb-4"
        label="Lọc trạng thái"
        value={status}
        onChange={(v) => { setStatus(v); setPage(1); }}
        tabs={[{ id: '', label: 'Tất cả', count: data?.total }, ...ORDER_STATUS_ORDER.map((s) => ({ id: s, label: ORDER_STATUS[s].label, count: data?.counts[s] }))]}
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Tìm theo mã đơn hoặc tên khách hàng…" compact className="flex-1" />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-muted">Ngày đặt:</span>
          <DateRangeFilter presets={false} {...range} onChange={(v) => { setRange(v); setPage(1); }} />
          {(range.from || range.to) && (
            <button onClick={() => { setRange({ preset: 'custom' }); setPage(1); }} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
              <X size={13} /> Xóa ngày
            </button>
          )}
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={data?.page.content}
        rowKey={(o) => o._id}
        loading={loading}
        error={error}
        onRetry={reload}
        minWidth={1080}
        empty={{ title: 'Không có đơn hàng phù hợp', description: 'Thử thay đổi từ khóa, trạng thái hoặc khoảng ngày.' }}
        footer={data && <Pagination page={data.page.page} totalPages={data.page.totalPages} totalElements={data.page.totalElements} size={data.page.size} unit="đơn hàng" onChange={setPage} />}
      />
    </div>
  );
}
