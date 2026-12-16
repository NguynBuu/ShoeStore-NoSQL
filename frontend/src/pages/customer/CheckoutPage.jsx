import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AlertTriangle, ArrowLeft, Banknote, CheckCircle2, Lock, ShoppingBag } from 'lucide-react';
import { PROVINCES } from '@/constants';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { cartService } from '@/services/cartService';
import { orderService, validateAddress } from '@/services/orderService';
import { ApiError } from '@/services/http';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatVND, resolveImage } from '@/utils/format';
import Breadcrumb from '@/components/ui/Breadcrumb';
import Button, { LinkButton } from '@/components/ui/Button';
import { SelectField, TextareaField, TextField } from '@/components/ui/Field';
import { EmptyState, PageLoader } from '@/components/ui/States';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export default function CheckoutPage() {
  useDocumentTitle('Thanh toán');
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const cart = useAsync(() => cartService.get(), []);
  const [form, setForm] = useState({ recipientName: user?.fullName ?? '', phone: user?.phone ?? '', province: '', address: '', note: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const lock = useRef(false);
  const idempotencyKey = useRef(newKey());
  const placed = useRef(false);

  useEffect(() => {
    // Prefill province/address from the customer's most recent order.
    orderService
      .listMine({ page: 1, size: 1 })
      .then((r) => {
        const last = r.page.content[0]?.shippingAddress;
        if (last) setForm((f) => ({ ...f, province: f.province || last.province, address: f.address || last.address }));
      })
      .catch(() => undefined);
  }, []);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: '' }));
  };

  const data = cart.data;

  const submit = async (e) => {
    e.preventDefault();
    if (lock.current || !data) return;
    const v = validateAddress(form);
    setErrors(v);
    if (Object.keys(v).length) {
      toast.warning('Vui lòng kiểm tra thông tin giao hàng');
      return;
    }
    lock.current = true;
    setSubmitting(true);
    setServerError(null);
    try {
      const order = await orderService.checkout({
        shippingAddress: form,
        expectedItems: data.items.map((i) => ({ sku: i.sku, unitPrice: i.price, quantity: i.quantity })),
        idempotencyKey: idempotencyKey.current,
      });
      placed.current = true;
      toast.success('Đặt hàng thành công!', `Mã đơn hàng ${order.orderCode}`);
      navigate(`/orders/success/${order._id}`, { replace: true });
    } catch (err) {
      const apiErr = err;
      if (apiErr.fieldErrors) setErrors(apiErr.fieldErrors);
      setServerError(apiErr.message);
      toast.error(apiErr.code === 'PRICE_CHANGED' ? 'Giá sản phẩm đã thay đổi' : 'Không thể đặt hàng', apiErr.message);
      cart.reload();
      lock.current = false;
      setSubmitting(false);
    }
  };

  if (cart.loading && !data) return <PageLoader label="Đang chuẩn bị đơn hàng…" />;
  if (!data || (data.items.length === 0 && !placed.current)) {
    return (
      <div className="container-shop py-16">
        <EmptyState
          icon={<ShoppingBag size={26} strokeWidth={1.6} />}
          title="Không có sản phẩm để thanh toán"
          description="Giỏ hàng của bạn đang trống. Hãy thêm sản phẩm trước khi đặt hàng."
          action={<LinkButton to="/products">Tiếp tục mua sắm</LinkButton>}
        />
      </div>
    );
  }

  return (
    <div className="container-shop py-8 lg:py-10">
      <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Giỏ hàng', to: '/cart' }, { label: 'Thanh toán' }]} />
      <div className="mt-4 mb-7 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[36px] leading-tight font-semibold sm:text-[42px]">Thanh toán</h1>
        <Link to="/cart" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
          <ArrowLeft size={16} /> Quay lại giỏ hàng
        </Link>
      </div>

      {data.hasIssues && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-card border border-danger/20 bg-danger-soft px-4 py-3.5 text-sm text-danger" role="alert">
          <AlertTriangle size={18} className="shrink-0" />
          <span className="flex-1">Giỏ hàng có sản phẩm không còn khả dụng hoặc vượt tồn kho. Vui lòng cập nhật giỏ hàng trước khi đặt.</span>
          <LinkButton to="/cart" size="sm" variant="danger">
            Cập nhật giỏ hàng
          </LinkButton>
        </div>
      )}
      {serverError && !data.hasIssues && (
        <div className="mb-6 flex items-start gap-3 rounded-card border border-warning/25 bg-warning-soft px-4 py-3.5 text-sm text-warning" role="alert">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>{serverError} Thông tin đơn hàng bên phải đã được cập nhật theo dữ liệu mới nhất.</span>
        </div>
      )}

      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          <section className="card p-6 sm:p-7">
            <h2 className="flex items-center gap-3 text-lg font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">1</span>
              Thông tin giao hàng
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <TextField label="Họ và tên người nhận" required autoComplete="name" value={form.recipientName} onChange={set('recipientName')} error={errors.recipientName} placeholder="Nguyễn Văn A" />
              <TextField label="Số điện thoại" required type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} placeholder="0912345678" />
              <SelectField
                label="Tỉnh/Thành phố"
                required
                className="sm:col-span-2"
                value={form.province}
                onChange={set('province')}
                error={errors.province}
                placeholder="Chọn tỉnh/thành phố"
                options={PROVINCES.map((p) => ({ value: p, label: p }))}
              />
              <TextField
                label="Địa chỉ giao hàng"
                required
                className="sm:col-span-2"
                autoComplete="street-address"
                value={form.address}
                onChange={set('address')}
                error={errors.address}
                placeholder="Số nhà, tên đường, phường/xã"
              />
              <TextareaField
                label="Ghi chú giao hàng"
                className="sm:col-span-2"
                rows={3}
                maxLength={250}
                showCount
                value={form.note}
                onChange={set('note')}
                error={errors.note}
                placeholder="Ví dụ: Gọi trước khi giao, giao giờ hành chính…"
              />
            </div>
          </section>

          <section className="card p-6 sm:p-7">
            <h2 className="flex items-center gap-3 text-lg font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">2</span>
              Phương thức thanh toán
            </h2>
            <label className="mt-5 flex cursor-pointer items-start gap-4 rounded-card border-2 border-primary bg-mint/30 p-4">
              <input type="radio" name="payment" checked readOnly className="mt-1 h-4 w-4 accent-primary" />
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-soft">
                <Banknote size={22} />
              </span>
              <span>
                <span className="block font-semibold text-ink">Thanh toán khi nhận hàng (COD)</span>
                <span className="mt-0.5 block text-[13px] text-muted">Bạn thanh toán bằng tiền mặt cho nhân viên giao hàng khi nhận được sản phẩm.</span>
              </span>
              <CheckCircle2 size={20} className="ml-auto shrink-0 text-primary" />
            </label>
          </section>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="card p-6">
            <h2 className="text-lg font-semibold">Đơn hàng của bạn</h2>
            <ul className="mt-4 max-h-[340px] space-y-4 overflow-y-auto pr-1 scrollbar-thin">
              {data.items.map((i) => (
                <li key={i.sku} className="flex gap-3">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-cream">
                    <img src={resolveImage(i.image)} alt="" className="h-full w-full object-cover" />
                    <span className="absolute -top-0 -right-0 flex h-5 min-w-5 items-center justify-center rounded-bl-lg bg-primary px-1 text-[11px] font-bold text-white">{i.quantity}</span>
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="line-clamp-1 font-semibold text-ink">{i.name}</p>
                    <p className="text-xs text-muted">
                      {i.color} · Size {i.size}
                    </p>
                    {i.issue && <p className="text-xs text-danger">{i.issue.message}</p>}
                    {i.previousPrice != null && <p className="text-xs text-info">Giá mới: {formatVND(i.price)}</p>}
                  </div>
                  <p className="text-sm font-semibold tabular-nums">{formatVND(i.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-5 space-y-3 border-t border-line pt-5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Tạm tính</dt>
                <dd className="font-semibold tabular-nums">{formatVND(data.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Phí vận chuyển</dt>
                <dd className="font-semibold tabular-nums">{formatVND(data.shippingFee)}</dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-line pt-4">
                <dt className="font-semibold">Tổng thanh toán</dt>
                <dd className="text-[22px] font-bold text-primary tabular-nums">{formatVND(data.total)}</dd>
              </div>
            </dl>
            <Button type="submit" size="lg" block className="mt-6" loading={submitting} disabled={data.hasIssues || submitting} icon={!submitting ? <Lock size={16} /> : undefined}>
              {submitting ? 'Đang xử lý đơn hàng…' : 'Xác nhận đặt hàng'}
            </Button>
            <p className="mt-3 text-center text-xs text-muted">Hệ thống sẽ kiểm tra lại giá và tồn kho trước khi tạo đơn hàng.</p>
          </div>
        </aside>
      </form>
    </div>
  );
}
