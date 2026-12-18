import { useState } from 'react';
import { Eye, EyeOff, FolderTree, PencilLine, Plus, Trash2 } from 'lucide-react';
import { useAsync, useDebounce, useDocumentTitle } from '@/hooks/useAsync';
import { categoryService } from '@/services/categoryService.mock';
import { ApiError } from '@/services/http';
import { useToast } from '@/context/ToastContext';
import { formatDate, shortId } from '@/utils/format';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import Button, { IconButton } from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import SearchInput from '@/components/ui/SearchInput';
import Pagination from '@/components/ui/Pagination';
import { StatusBadge } from '@/components/ui/Badge';
import Modal, { ConfirmDialog } from '@/components/ui/Modal';
import { Switch, TextareaField, TextField } from '@/components/ui/Field';
export default function AdminCategoriesPage() {
  useDocumentTitle('Quản lý danh mục');
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(() => categoryService.adminList({ q: dq, status, page }), [dq, status, page]);

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', status: 'ACTIVE' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const openForm = (c) => {
    setEditing(c);
    setErrors({});
    setForm(c === 'new' ? { name: '', description: '', status: 'ACTIVE' } : { name: c.name, description: c.description, status: c.status });
  };

  const save = async () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Vui lòng nhập tên danh mục';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      if (editing === 'new') await categoryService.create(form);
      else if (editing) await categoryService.update(editing._id, form);
      toast.success(editing === 'new' ? 'Đã thêm danh mục mới' : 'Đã cập nhật danh mục', form.name);
      setEditing(null);
    } catch (err) {
      const a = err;
      if (a.fieldErrors) setErrors(a.fieldErrors);
      toast.error('Không thể lưu danh mục', a.message);
    } finally {
      setSaving(false);
    }
  };

  const run = async (fn, success, done) => {
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      done();
    } catch (e) {
      toast.error('Thao tác thất bại', e.message);
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'code', header: 'Mã', render: (c) => <span className="font-mono text-xs font-semibold text-muted">{shortId(c._id)}</span>, width: '96px' },
    {
      key: 'name',
      header: 'Tên danh mục',
      render: (c) => (
        <div>
          <p className="font-semibold text-ink">{c.name}</p>
          <p className="text-xs text-muted">Tạo ngày {formatDate(c.createdAt)}</p>
        </div>
      ),
    },
    { key: 'desc', header: 'Mô tả', render: (c) => <p className="line-clamp-2 max-w-[360px] text-[13px] text-muted">{c.description || '—'}</p> },
    { key: 'count', header: 'Sản phẩm', align: 'center', render: (c) => <span className="font-semibold tabular-nums">{c.productCount}</span> },
    { key: 'status', header: 'Trạng thái', render: (c) => <StatusBadge type="category" value={c.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (c) => (
        <div className="flex justify-end gap-1">
          <IconButton size="sm" label="Chỉnh sửa" icon={<PencilLine size={15} />} onClick={() => openForm(c)} />
          <IconButton size="sm" label={c.status === 'ACTIVE' ? 'Ẩn danh mục' : 'Hiển thị danh mục'} icon={c.status === 'ACTIVE' ? <EyeOff size={15} /> : <Eye size={15} />} onClick={() => setToggling(c)} />
          <IconButton
            size="sm"
            label={c.productCount > 0 ? 'Không thể xóa danh mục đang có sản phẩm' : 'Xóa danh mục'}
            icon={<Trash2 size={15} />}
            className="hover:bg-danger-soft! hover:text-danger"
            disabled={c.productCount > 0}
            onClick={() => setDeleting(c)}
          />
        </div>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        icon={FolderTree}
        title="Quản lý danh mục"
        description="Thêm, chỉnh sửa và ẩn/hiện danh mục giày trên cửa hàng."
        actions={
          <Button icon={<Plus size={17} />} onClick={() => openForm('new')}>
            Thêm danh mục
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Tìm theo tên danh mục…" className="flex-1" compact />
        <select aria-label="Lọc trạng thái" className="input input-sm w-full bg-white sm:w-52" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hiển thị</option>
          <option value="INACTIVE">Đã ẩn</option>
        </select>
      </div>
      <DataTable
        columns={columns}
        rows={data?.content}
        rowKey={(c) => c._id}
        loading={loading}
        error={error}
        onRetry={reload}
        empty={{ title: 'Không tìm thấy danh mục', description: 'Thử thay đổi từ khóa hoặc bộ lọc trạng thái.' }}
        footer={data && <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} size={data.size} unit="danh mục" onChange={setPage} />}
      />
      <p className="mt-3 text-xs text-muted">Danh mục đang chứa sản phẩm không thể xóa vĩnh viễn — hãy ẩn danh mục để ngừng kinh doanh.</p>

      <Modal
        open={!!editing}
        onClose={() => !saving && setEditing(null)}
        title={editing === 'new' ? 'Thêm danh mục' : 'Chỉnh sửa danh mục'}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={save} loading={saving}>
              {editing === 'new' ? 'Thêm danh mục' : 'Lưu thay đổi'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextField label="Tên danh mục" required value={form.name} maxLength={60} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setErrors((x) => ({ ...x, name: '' })); }} error={errors.name} placeholder="VD: Giày sandal" />
          <TextareaField label="Mô tả" rows={4} maxLength={300} showCount value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} error={errors.description} placeholder="Mô tả ngắn hiển thị trên trang danh mục" />
          <Switch checked={form.status === 'ACTIVE'} onChange={(v) => setForm((f) => ({ ...f, status: v ? 'ACTIVE' : 'INACTIVE' }))} label="Hiển thị trên cửa hàng" description="Danh mục bị ẩn sẽ không xuất hiện và sản phẩm thuộc danh mục không thể mua." />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toggling}
        onClose={() => setToggling(null)}
        loading={busy}
        tone={toggling?.status === 'ACTIVE' ? 'danger' : 'primary'}
        title={toggling?.status === 'ACTIVE' ? `Ẩn danh mục “${toggling?.name}”?` : `Hiển thị danh mục “${toggling?.name}”?`}
        message={
          toggling?.status === 'ACTIVE'
            ? `${toggling.productCount} sản phẩm thuộc danh mục sẽ bị ẩn khỏi cửa hàng và không thể đặt mua cho đến khi hiển thị lại.`
            : 'Danh mục và các sản phẩm đang bán thuộc danh mục sẽ xuất hiện trở lại trên cửa hàng.'
        }
        confirmLabel={toggling?.status === 'ACTIVE' ? 'Ẩn danh mục' : 'Hiển thị'}
        onConfirm={() => {
          if (toggling)
            run(() => categoryService.setStatus(toggling._id, toggling.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'), toggling.status === 'ACTIVE' ? 'Đã ẩn danh mục' : 'Đã hiển thị danh mục', () => setToggling(null));
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        loading={busy}
        tone="danger"
        title={`Xóa danh mục “${deleting?.name}”?`}
        message="Danh mục không có sản phẩm nên có thể xóa vĩnh viễn. Thao tác này không thể hoàn tác."
        confirmLabel="Xóa vĩnh viễn"
        onConfirm={() => {
          if (deleting) run(() => categoryService.remove(deleting._id), 'Đã xóa danh mục', () => setDeleting(null));
        }}
      />
    </div>
  );
}
