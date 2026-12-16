import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AlertTriangle, ArrowLeft, ArrowRight, Info, ShieldCheck, ShoppingBag, Trash2, TrendingUp } from 'lucide-react';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { cartService } from '@/services/cartService';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn, formatVND, resolveImage } from '@/utils/format';
import Breadcrumb from '@/components/ui/Breadcrumb';
import Button, { LinkButton } from '@/components/ui/Button';
import QuantityStepper from '@/components/ui/QuantityStepper';
import ColorSwatch from '@/components/ui/ColorSwatch';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';

function CartRow({ line, onRemove }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const blocking = !!line.issue && line.issue.type !== 'INSUFFICIENT_STOCK';
  const change = async (q) => {
    setBusy(true);
    try {
      await cartService.setQuantity(line.sku, q);
    } catch (e) {
      toast.error('Không thể cập nhật số lượng', e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className={cn('p-4 sm:p-5', blocking && 'bg-[#fdf8f6]')}>
      <div className="flex gap-4">
        <Link to={`/products/${line.productId}`} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-cream sm:h-28 sm:w-28">
          <img src={resolveImage(line.image)} alt={line.name} className={cn('h-full w-full object-cover', blocking && 'opacity-50 grayscale')} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">{line.brand}</p>
              <Link to={`/products/${line.productId}`} className="line-clamp-2 font-semibold text-ink hover:text-primary">
                {line.name}
              </Link>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                {line.color && (
                  <span className="inline-flex items-center gap-1.5">
                    <ColorSwatch color={line.color} size={12} /> {line.color}
                  </span>
                )}
                {line.size && <span>Size {line.size}</span>}
                <span className="font-mono text-xs">SKU: {line.sku}</span>
              </div>
            </div>
            <button onClick={onRemove} className="-mt-1 -mr-1 shrink-0 rounded-full p-2 text-muted transition hover:bg-danger-soft hover:text-danger" aria-label={`Xóa ${line.name} khỏi giỏ hàng`}>
              <Trash2 size={17} />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-4">
              <QuantityStepper size="sm" value={line.quantity} onChange={change} max={Math.max(line.quantity, line.stock)} disabled={busy || blocking} />
              <div className="text-sm">
                <p className="text-muted">Đơn giá</p>
                <p className="font-semibold text-ink tabular-nums">{formatVND(line.price)}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted">Thành tiền</p>
              <p className={cn('text-base font-bold tabular-nums', line.issue ? 'text-muted line-through' : 'text-primary')}>{formatVND(line.lineTotal)}</p>
            </div>
          </div>

          {line.issue && (
            <div className={cn('mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-[13px]', blocking ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning')} role="alert">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>
                {line.issue.message}
                {blocking && '. Vui lòng xóa sản phẩm này để tiếp tục đặt hàng.'}
              </span>
            </div>
          )}
          {line.previousPrice != null && !blocking && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-info-soft px-3 py-2 text-[13px] text-info">
              <TrendingUp size={15} className="shrink-0" />
              <span className="flex-1">
                Giá đã thay đổi từ <span className="line-through">{formatVND(line.previousPrice)}</span> thành <strong>{formatVND(line.price)}</strong> kể từ khi bạn thêm vào giỏ.
              </span>
              <button onClick={() => cartService.acceptPrice(line.sku)} className="font-semibold underline-offset-4 hover:underline">
                Đã hiểu
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export default function CartPage() {
  useDocumentTitle('Giỏ hàng');
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(() => cartService.get(), [user?._id]);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  const confirmRemove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await cartService.remove(removing.sku);
      toast.success('Đã xóa khỏi giỏ hàng', removing.name);
      setRemoving(null);
    } catch (e) {
      toast.error('Không thể xóa sản phẩm', e.message);
    } finally {
      setBusy(false);
    }
  };

  const checkout = () => {
    if (!user) navigate('/login?redirect=/checkout');
    else navigate('/checkout');
  };

  const validCount = data?.items.filter((i) => !i.issue).reduce((s, i) => s + i.quantity, 0) ?? 0;

  return (
    <div className="container-shop py-8 lg:py-10">
      <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Giỏ hàng' }]} />
      <div className="mt-4 mb-7 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[36px] leading-tight font-semibold sm:text-[42px]">Giỏ hàng</h1>
        {data && data.items.length > 0 && (
          <Link to="/products" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
            <ArrowLeft size={16} /> Tiếp tục mua sắm
          </Link>
        )}
      </div>

      {isAdmin ? (
        <div className="card">
          <EmptyState icon={<Info size={26} />} title="Tài khoản quản trị không thể mua hàng" description="Vui lòng đăng nhập bằng tài khoản khách hàng để sử dụng giỏ hàng." action={<LinkButton to="/admin">Về trang quản trị</LinkButton>} />
        </div>
      ) : error ? (
        <div className="card">
          <ErrorState message={error.message} onRetry={reload} />
        </div>
      ) : loading && !data ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <Skeleton className="h-80 rounded-card" />
          <Skeleton className="h-72 rounded-card" />
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ShoppingBag size={26} strokeWidth={1.6} />}
            title="Giỏ hàng của bạn đang trống"
            description="Hãy khám phá những đôi giày mới nhất và thêm sản phẩm yêu thích vào giỏ hàng nhé."
            action={<LinkButton to="/products" iconRight={<ArrowRight size={16} />}>Khám phá sản phẩm</LinkButton>}
          />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            {data.hasIssues && (
              <div className="flex items-start gap-3 rounded-card border border-danger/20 bg-danger-soft px-4 py-3.5 text-sm text-danger" role="alert">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <span>Một số sản phẩm trong giỏ không còn khả dụng hoặc vượt quá tồn kho. Vui lòng cập nhật trước khi đặt hàng.</span>
              </div>
            )}
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5 text-sm">
                <span className="font-semibold">{data.items.length} sản phẩm ({data.totalQuantity} đôi)</span>
                <span className="text-muted">Thêm vào giỏ không giữ hàng trong kho</span>
              </div>
              <ul className="divide-y divide-line-soft">
                {data.items.map((line) => (
                  <CartRow key={line.sku} line={line} onRemove={() => setRemoving(line)} />
                ))}
              </ul>
            </div>
          </div>

          <aside className="lg:sticky lg:top-28 lg:self-start">
            <div className="card p-6">
              <h2 className="text-lg font-semibold">Tóm tắt đơn hàng</h2>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">Tạm tính ({validCount} sản phẩm)</dt>
                  <dd className="font-semibold tabular-nums">{formatVND(data.subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Phí vận chuyển</dt>
                  <dd className="font-semibold tabular-nums">{formatVND(data.shippingFee)}</dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-line pt-4">
                  <dt className="font-semibold">Tổng cộng</dt>
                  <dd className="text-[22px] font-bold text-primary tabular-nums">{formatVND(data.total)}</dd>
                </div>
              </dl>
              <Button size="lg" block className="mt-6" disabled={data.hasIssues || validCount === 0} onClick={checkout} iconRight={<ArrowRight size={17} />}>
                Tiến hành đặt hàng
              </Button>
              {!user && <p className="mt-3 text-center text-xs text-muted">Bạn cần đăng nhập để đặt hàng. Giỏ hàng sẽ được giữ lại.</p>}
              {data.hasIssues && <p className="mt-3 text-center text-xs text-danger">Vui lòng xử lý các sản phẩm được đánh dấu.</p>}
              <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-cream p-3 text-xs text-muted">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary" />
                Thanh toán khi nhận hàng (COD). Phí giao hàng đồng giá trên toàn quốc.
              </div>
            </div>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={confirmRemove}
        loading={busy}
        tone="danger"
        title="Xóa sản phẩm khỏi giỏ hàng?"
        message={removing ? `${removing.name}${removing.color ? ` · ${removing.color}` : ''}${removing.size ? ` · Size ${removing.size}` : ''}` : ''}
        confirmLabel="Xóa sản phẩm"
      />
    </div>
  );
}
