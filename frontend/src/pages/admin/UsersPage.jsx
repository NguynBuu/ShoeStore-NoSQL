import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Eye, Lock, LockOpen, UserCheck, UserX, Users } from 'lucide-react';
import { useAsync, useDebounce, useDocumentTitle } from '@/hooks/useAsync';
import { userService } from '@/services/userService';
import { useToast } from '@/context/ToastContext';
import { formatDate, formatVND, initials } from '@/utils/format';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import Button, { IconButton } from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import SearchInput from '@/components/ui/SearchInput';
import Pagination from '@/components/ui/Pagination';
import KpiCard from '@/components/ui/KpiCard';
import { StatusBadge } from '@/components/ui/Badge';
import Modal, { ConfirmDialog } from '@/components/ui/Modal';
import { ErrorState, PageLoader } from '@/components/ui/States';
function UserDetailModal({ id, onClose, onToggle }) {
  const { data, error, reload } = useAsync((signal) => userService.get(id, signal), [id]);
  const u = data?.user;
  return (
    <Modal open onClose={onClose} size="lg" title="Thông tin khách hàng" footer={u && (
      <Button variant={u.status === 'ACTIVE' ? 'danger-soft' : 'primary'} icon={u.status === 'ACTIVE' ? <Lock size={15} /> : <LockOpen size={15} />} onClick={() => onToggle(u)}>
        {u.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
      </Button>
    )}>
      {error ? <ErrorState message={error.message} onRetry={reload} /> : !data || !u ? (
        <PageLoader />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-4 rounded-card bg-brand-gradient-soft p-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-lg font-bold text-primary shadow-soft">{initials(u.fullName)}</span>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold">{u.fullName}</p>
              <p className="text-sm text-muted">{u.email} · {u.phone}</p>
            </div>
            <StatusBadge type="user" value={u.status} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Ngày đăng ký', formatDate(u.createdAt)],
              ['Số đơn hàng', data.stats.orderCount],
              ['Đơn hoàn thành', data.stats.completed],
              ['Tổng chi tiêu', formatVND(data.stats.totalSpent)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line p-3">
                <p className="text-xs text-muted">{k}</p>
                <p className="mt-0.5 font-semibold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Lịch sử đơn hàng</p>
            {data.orders.length ? (
              <ul className="divide-y divide-line-soft rounded-xl border border-line">
                {data.orders.map((o) => (
                  <li key={o._id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <Link to={`/admin/orders/${o._id}`} onClick={onClose} className="font-mono font-semibold text-primary hover:underline">{o.orderCode}</Link>
                    <span className="text-muted">{formatDate(o.createdAt)}</span>
                    <span className="font-semibold tabular-nums">{formatVND(o.totalAmount)}</span>
                    <StatusBadge type="order" value={o.status} size="sm" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">Khách hàng chưa có đơn hàng.</p>
            )}
          </div>
          <p className="text-xs text-muted">Mật khẩu không bao giờ được hiển thị. Khách hàng có lịch sử đơn hàng không thể bị xóa vĩnh viễn — hãy khóa tài khoản nếu cần.</p>
        </div>
      )}
    </Modal>
  );
}

export default function AdminUsersPage() {
  useDocumentTitle('Quản lý khách hàng');
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync((signal) => userService.list({ q: dq, status, page }, signal), [dq, status, page]);
  useEffect(() => {
    if (data?.page && page > Math.max(1, data.page.totalPages)) setPage(Math.max(1, data.page.totalPages));
  }, [data?.page, page]);
  const [viewing, setViewing] = useState(null);
  const [toggling, setToggling] = useState(null);
  const [busy, setBusy] = useState(false);
  const s = data?.summary;

  const toggle = async () => {
    if (!toggling) return;
    setBusy(true);
    const lock = toggling.status === 'ACTIVE';
    try {
      await userService.setStatus(toggling._id, lock ? 'LOCKED' : 'ACTIVE');
      toast.success(lock ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản', toggling.fullName);
      setToggling(null);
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
      key: 'name',
      header: 'Khách hàng',
      render: (u) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-beige text-xs font-bold text-[#74532f]">{initials(u.fullName)}</span>
          <button onClick={() => setViewing(u._id)} className="text-left font-semibold hover:text-primary">{u.fullName}</button>
        </div>
      ),
    },
    { key: 'email', header: 'Email', render: (u) => <span className="text-[13px]">{u.email}</span> },
    { key: 'phone', header: 'Điện thoại', render: (u) => <span className="text-[13px] tabular-nums">{u.phone}</span> },
    { key: 'created', header: 'Ngày đăng ký', render: (u) => <span className="text-[13px] text-muted">{formatDate(u.createdAt)}</span> },
    { key: 'orders', header: 'Số đơn', align: 'center', render: (u) => <span className="font-semibold tabular-nums">{u.orderCount}</span> },
    { key: 'spent', header: 'Tổng chi tiêu', align: 'right', render: (u) => <span className="tabular-nums">{formatVND(u.totalSpent)}</span> },
    { key: 'status', header: 'Trạng thái', render: (u) => <StatusBadge type="user" value={u.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (u) => (
        <div className="flex justify-end gap-0.5">
          <IconButton size="sm" label="Xem chi tiết" icon={<Eye size={15} />} onClick={() => setViewing(u._id)} />
          <IconButton size="sm" label={u.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'} icon={u.status === 'ACTIVE' ? <Lock size={15} /> : <LockOpen size={15} />} className={u.status === 'ACTIVE' ? 'hover:bg-danger-soft! hover:text-danger' : 'hover:text-success'} onClick={() => setToggling(u)} />
        </div>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader icon={Users} title="Quản lý khách hàng" description="Xem thông tin, lịch sử mua hàng và khóa/mở khóa tài khoản khách hàng." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <KpiCard loading={!s} label="Tổng khách hàng" value={s?.total} icon={<Users size={20} />} tone="mint" onClick={() => { setStatus(''); setPage(1); }} active={status === ''} />
        <KpiCard loading={!s} label="Đang hoạt động" value={s?.active} icon={<UserCheck size={20} />} tone="sage" onClick={() => { setStatus('ACTIVE'); setPage(1); }} active={status === 'ACTIVE'} />
        <KpiCard loading={!s} label="Đã khóa" value={s?.locked} icon={<UserX size={20} />} tone="danger" onClick={() => { setStatus('LOCKED'); setPage(1); }} active={status === 'LOCKED'} />
      </div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Tìm theo tên, email hoặc số điện thoại…" compact className="flex-1" />
        <select aria-label="Lọc trạng thái" className="input input-sm w-full bg-white sm:w-52" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Hoạt động</option>
          <option value="LOCKED">Đã khóa</option>
        </select>
      </div>
      <DataTable
        columns={columns}
        rows={data?.page.content}
        rowKey={(u) => u._id}
        loading={loading}
        error={error}
        onRetry={reload}
        minWidth={980}
        empty={{ title: 'Không tìm thấy khách hàng' }}
        footer={data && <Pagination page={data.page.page} totalPages={data.page.totalPages} totalElements={data.page.totalElements} size={data.page.size} unit="khách hàng" onChange={setPage} />}
      />
      {viewing && <UserDetailModal id={viewing} onClose={() => setViewing(null)} onToggle={(u) => setToggling(u)} />}
      <ConfirmDialog
        open={!!toggling}
        onClose={() => setToggling(null)}
        onConfirm={toggle}
        loading={busy}
        tone={toggling?.status === 'ACTIVE' ? 'danger' : 'primary'}
        title={toggling?.status === 'ACTIVE' ? `Khóa tài khoản ${toggling?.fullName}?` : `Mở khóa tài khoản ${toggling?.fullName}?`}
        message={toggling?.status === 'ACTIVE' ? 'Khách hàng sẽ không thể đăng nhập cho đến khi được mở khóa. Lịch sử đơn hàng vẫn được giữ nguyên.' : 'Khách hàng có thể đăng nhập và mua sắm trở lại.'}
        confirmLabel={toggling?.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
      />
    </div>
  );
}
