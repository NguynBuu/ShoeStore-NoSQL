import { useState } from 'react';
import { Link } from 'react-router';
import { AlertOctagon, ArrowRight, FileText, FileSpreadsheet, LayoutDashboard, Package, ShoppingCart, TrendingUp, TriangleAlert, Users, Wallet } from 'lucide-react';
import { ORDER_STATUS } from '@/constants';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { dashboardService } from '@/services/dashboardService';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import Button from '@/components/ui/Button';
import { formatCompactVND, formatDate, formatNumber, formatVND, handleImageError, resolveImage } from '@/utils/format';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import KpiCard from '@/components/ui/KpiCard';
import { BarChart, DonutChart, HBarChart } from '@/components/ui/Charts';
import { StatusBadge } from '@/components/ui/Badge';
import ColorSwatch from '@/components/ui/ColorSwatch';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import DateRangeFilter, { rangeFromPreset } from '@/components/admin/DateRangeFilter';

const STATUS_COLORS = {
  PENDING: '#E7B566',
  CONFIRMED: '#8DB4CF',
  SHIPPING: '#8FCBB9',
  COMPLETED: '#304C45',
  CANCELLED: '#E7A096',
};

function Panel({ title, subtitle, action, children, className }) {
  return (
    <section className={`card flex flex-col p-5 sm:p-6 ${className ?? ''}`}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  );
}

export default function DashboardPage() {
  useDocumentTitle('Tổng quan quản trị');
  const [range, setRange] = useState({ preset: '365d', ...rangeFromPreset('365d') });
  const { data: loadedData, loading, error, reload } = useAsync((signal) => {
    if (!range.from || !range.to || Date.parse(range.to) - Date.parse(range.from) > 365 * 86400000 || range.from > range.to) {
      throw new Error('Chọn đủ hai ngày trong khoảng tối đa 366 ngày.');
    }
    return dashboardService.stats({ from: range.from, to: range.to }, signal);
  }, [range.from, range.to]);
  const toast = useToast();
  const { isAdmin } = useAuth();
  const [exporting, setExporting] = useState(null);
  const [fresh, setFresh] = useState(null);
  const data = fresh?.base === loadedData && loadedData ? fresh.report : loadedData;
  const k = data?.kpis;

  const exportReport = async (format) => {
    if (!isAdmin || !data || loading || error || exporting) return;
    setExporting(format);
    try {
      // Refresh once so the exported stock snapshot is current and the displayed figures match.
      const report = await dashboardService.stats({ from: data.from, to: data.to });
      const now = new Date();
      setFresh({ base: loadedData, report });
      const { downloadDashboardReport } = await import('@/services/dashboardReport');
      await downloadDashboardReport(format, report, now);
      toast.success('Đã xuất báo cáo', format === 'pdf' ? 'Tệp PDF đã được tải xuống.' : 'Tệp Excel đã được tải xuống.');
    } catch (e) {
      toast.error('Không thể xuất báo cáo', e.message || 'Vui lòng thử lại.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div>
      <AdminPageHeader
        icon={LayoutDashboard}
        title="Tổng quan"
        description="Số liệu được tính trực tiếp từ dữ liệu đơn hàng, sản phẩm và khách hàng của cửa hàng."
        actions={
          <>
            <DateRangeFilter allowAll={false} {...range} onChange={setRange} />
            {isAdmin && (
              <>
                <Button size="sm" icon={<FileText size={16} />} loading={exporting === 'pdf'} disabled={!data || loading || !!error || !!exporting} onClick={() => exportReport('pdf')}>Xuất PDF</Button>
                <Button size="sm" variant="outline" icon={<FileSpreadsheet size={16} />} loading={exporting === 'xlsx'} disabled={!data || loading || !!error || !!exporting} onClick={() => exportReport('xlsx')}>Xuất Excel</Button>
              </>
            )}
          </>
        }
      />

      {error ? (
        <div className="card">
          <ErrorState message={error.message} onRetry={reload} />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard loading={!k} label="Tổng doanh thu" value={k ? formatVND(k.revenue) : ''} icon={<Wallet size={20} />} tone="mint" hint={k && `Từ ${k.completedOrders} đơn hoàn thành`} />
            <KpiCard loading={!k} label="Tổng đơn hàng" value={k ? formatNumber(k.totalOrders) : ''} icon={<ShoppingCart size={20} />} tone="beige" hint={k && `Giá trị TB: ${formatVND(k.avgOrderValue)}`} />
            <KpiCard loading={!k} label="Tổng sản phẩm" value={k ? formatNumber(k.totalProducts) : ''} icon={<Package size={20} />} tone="blush" hint={k && `${k.activeProducts} sản phẩm đang bán`} />
            <KpiCard loading={!k} label="Tổng khách hàng" value={k ? formatNumber(k.totalCustomers) : ''} icon={<Users size={20} />} tone="sage" hint={k && `+${k.newCustomers} khách mới trong kỳ`} />
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Panel className="xl:col-span-2" title="Doanh thu theo tháng" subtitle="Chỉ tính đơn hàng Hoàn thành, theo ngày hoàn thành (completedAt)" action={<TrendingUp size={18} className="text-primary" />}>
              {loading && !data ? (
                <Skeleton className="h-[264px]" />
              ) : data && data.monthly.some((m) => m.revenue > 0) ? (
                <BarChart data={data.monthly.map((m) => ({ label: m.label, value: m.revenue, meta: `${m.orders} đơn hoàn thành` }))} format={formatVND} axisFormat={formatCompactVND} />
              ) : (
                <EmptyState compact title="Chưa có doanh thu trong khoảng thời gian này" />
              )}
            </Panel>
            <Panel title="Đơn hàng theo trạng thái" subtitle="Theo ngày tạo đơn trong kỳ">
              {loading && !data ? (
                <Skeleton className="h-[264px]" />
              ) : data ? (
                <DonutChart centerLabel="đơn hàng" data={data.byStatus.map((s) => ({ label: ORDER_STATUS[s.status].label, value: s.count, color: STATUS_COLORS[s.status] }))} />
              ) : null}
            </Panel>
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Panel
              className="xl:col-span-2"
              title="Đơn hàng gần đây"
              action={
                <Link to="/admin/orders" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
                  Xem tất cả <ArrowRight size={14} />
                </Link>
              }
            >
              {loading && !data ? (
                <Skeleton className="h-64" />
              ) : data && data.recentOrders.length ? (
                <div className="scrollbar-thin -mx-5 overflow-x-auto sm:-mx-6">
                  <table className="table-base min-w-[560px]">
                    <thead>
                      <tr>
                        <th>Mã đơn</th>
                        <th>Khách hàng</th>
                        <th>Ngày đặt</th>
                        <th className="text-right">Tổng tiền</th>
                        <th>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentOrders.map((o) => (
                        <tr key={o._id}>
                          <td>
                            <Link to={`/admin/orders/${o._id}`} className="font-mono font-semibold text-primary hover:underline">
                              {o.orderCode}
                            </Link>
                          </td>
                          <td className="font-medium">{o.customerName}</td>
                          <td className="text-muted">{formatDate(o.createdAt)}</td>
                          <td className="text-right font-semibold tabular-nums">{formatVND(o.totalAmount)}</td>
                          <td>
                            <StatusBadge type="order" value={o.status} size="sm" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState compact title="Không có đơn hàng trong kỳ" />
              )}
            </Panel>
            <Panel title="Top 5 sản phẩm bán chạy" subtitle="Theo số lượng bán trong đơn hoàn thành">
              {loading && !data ? (
                <Skeleton className="h-64" />
              ) : data && data.topProducts.length ? (
                <HBarChart data={data.topProducts.map((p) => ({ label: p.name, value: p.quantity, image: p.image, meta: formatVND(p.revenue) }))} format={(n) => `${n} đôi`} sub={(d) => `Doanh thu ${d.meta}`} />
              ) : (
                <EmptyState compact title="Chưa có sản phẩm bán ra trong kỳ" />
              )}
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel
              title="Biến thể sắp hết hàng"
              subtitle="Tồn kho từ 1 đến 5 sản phẩm"
              action={
                <Link to="/admin/inventory?filter=low" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
                  Quản lý <ArrowRight size={14} />
                </Link>
              }
            >
              {data?.lowStock.length ? (
                <ul className="scrollbar-thin max-h-[320px] divide-y divide-line-soft overflow-y-auto pr-1">
                  {data.lowStock.map((v) => (
                    <li key={v.sku} className="flex items-center gap-3 py-2.5">
                      <img onError={handleImageError} src={resolveImage(v.image)} alt="" className="h-10 w-10 rounded-lg bg-cream object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{v.productName}</p>
                        <p className="flex items-center gap-1.5 text-xs text-muted">
                          <ColorSwatch color={v.color} size={10} /> {v.color} · Size {v.size} · <span className="font-mono">{v.sku}</span>
                        </p>
                      </div>
                      <span className="flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-bold text-warning tabular-nums">
                        <TriangleAlert size={12} /> {v.stock}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : loading ? (
                <Skeleton className="h-40" />
              ) : (
                <EmptyState compact title="Không có biến thể sắp hết hàng" />
              )}
            </Panel>
            <Panel
              title="Cảnh báo hết hàng"
              subtitle="Biến thể đang bán nhưng tồn kho bằng 0"
              action={
                <Link to="/admin/inventory?filter=out" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
                  Nhập hàng <ArrowRight size={14} />
                </Link>
              }
            >
              {data?.outOfStock.length ? (
                <ul className="scrollbar-thin max-h-[320px] divide-y divide-line-soft overflow-y-auto pr-1">
                  {data.outOfStock.map((v) => (
                    <li key={v.sku} className="flex items-center gap-3 py-2.5">
                      <img onError={handleImageError} src={resolveImage(v.image)} alt="" className="h-10 w-10 rounded-lg bg-cream object-cover opacity-70 grayscale" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{v.productName}</p>
                        <p className="flex items-center gap-1.5 text-xs text-muted">
                          <ColorSwatch color={v.color} size={10} /> {v.color} · Size {v.size} · <span className="font-mono">{v.sku}</span>
                        </p>
                      </div>
                      <span className="flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-1 text-xs font-bold text-danger">
                        <AlertOctagon size={12} /> Hết hàng
                      </span>
                    </li>
                  ))}
                </ul>
              ) : loading ? (
                <Skeleton className="h-40" />
              ) : (
                <EmptyState compact title="Tất cả biến thể đều còn hàng" />
              )}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
