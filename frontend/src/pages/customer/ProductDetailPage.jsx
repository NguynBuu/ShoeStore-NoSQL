import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Droplets, HandCoins, PackageX, ShieldCheck, ShoppingBag, Sparkles, Truck, Zap } from 'lucide-react';
import { GENDER_LABEL, LOW_STOCK_THRESHOLD, SHIPPING_FEE } from '@/constants';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { productService } from '@/services/productService';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn, formatVND } from '@/utils/format';
import Breadcrumb from '@/components/ui/Breadcrumb';
import Button, { LinkButton } from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import QuantityStepper from '@/components/ui/QuantityStepper';
import Tabs from '@/components/ui/Tabs';
import { RatingStars } from '@/components/ui/RatingStars';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States';
import ProductGallery from '@/components/product/ProductGallery';
import VariantSelector from '@/components/product/VariantSelector';
import ReviewSection from '@/components/product/ReviewSection';
import { ProductGrid } from '@/components/product/ProductCard';
import SectionHeading from '@/components/product/SectionHeading';

const MATERIAL_KEYS = ['material', 'Chất liệu'];
const CARE_KEYS = ['careInstructions', 'Bảo quản'];
const ATTRIBUTE_LABELS = { material: 'Chất liệu', soleMaterial: 'Chất liệu đế', closureType: 'Kiểu đóng', cushioning: 'Đệm', heelHeight: 'Độ cao gót (cm)', heelType: 'Kiểu gót', toeStyle: 'Kiểu mũi', shaftHeight: 'Chiều cao cổ (cm)', strapType: 'Kiểu quai', sportType: 'Môn thể thao', shoeWeight: 'Trọng lượng', upperMaterial: 'Chất liệu thân', waterproof: 'Chống nước', careInstructions: 'Bảo quản' };
const displayAttribute = (value) => typeof value === 'object' ? JSON.stringify(value) : value === true ? 'Có' : value === false ? 'Không' : String(value ?? '—');

export default function ProductDetailPage() {
  const { id = '' } = useParams();
  const { user, isAdmin, loading: authLoading } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(null);
  const [sizeError, setSizeError] = useState('');
  const detail = useAsync((signal) => productService.detail(id, signal), [id]);
  const related = useAsync((signal) => productService.related(id, 4, signal), [id]);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useState('desc');

  const product = detail.data?.product;
  useDocumentTitle(product?.name ?? 'Sản phẩm');

  // Preselect the first colour that still has stock.
  useEffect(() => {
    if (!product) return;
    setColor((c) => c ?? product.variants.find((v) => v.status === 'ACTIVE' && v.stock > 0)?.color ?? null);
  }, [product]);

  const variant = useMemo(
    () => product?.variants.find((v) => v.color === color && v.size === size && v.status === 'ACTIVE') ?? null,
    [product, color, size],
  );
  const stock = variant?.stock ?? 0;

  useEffect(() => {
    if (variant && qty > variant.stock) setQty(Math.max(1, variant.stock));
  }, [variant, qty]);

  if (detail.loading && !detail.data) return <PageLoader label="Đang tải sản phẩm…" />;
  if (detail.error && ![400, 404].includes(detail.error.status)) return <div className="container-shop py-16"><ErrorState message={detail.error.message} onRetry={detail.reload} /></div>;
  if (detail.error || !product || !detail.data) {
    return (
      <div className="container-shop py-16">
        <EmptyState
          icon={<PackageX size={26} strokeWidth={1.6} />}
          title="Sản phẩm không khả dụng"
          description="Sản phẩm không tồn tại hoặc đã ngừng kinh doanh. Mời bạn tham khảo các mẫu giày khác."
          action={<LinkButton to="/products">Tiếp tục mua sắm</LinkButton>}
        />
      </div>
    );
  }

  const { category, rating, sold } = detail.data;
  const totalActiveStock = product.variants.filter((v) => v.status === 'ACTIVE').reduce((s, v) => s + v.stock, 0);

  const onColor = (c) => {
    setColor(c);
    if (size && !product.variants.some((v) => v.color === c && v.size === size && v.status === 'ACTIVE' && v.stock > 0)) setSize(null);
  };
  const onSize = (value) => { setSize(value); setSizeError(''); };
  const add = async (mode) => {
    if (!user) { navigate('/login?redirect=' + encodeURIComponent('/products/' + id)); return; }
    if (!variant || stock <= 0) { setSizeError('Vui lòng chọn size và màu còn hàng'); return; }
    setAdding(mode);
    try {
      await cart.add(product._id, variant.sku, qty);
      if (mode === 'buy') navigate('/cart');
      else toast.success('Đã thêm vào giỏ hàng', product.name + ' · ' + color + ' · Size ' + size);
    } catch (error) {
      toast.error('Không thể thêm vào giỏ hàng', error.message);
      detail.reload();
    } finally { setAdding(null); }
  };

  const attributes = product.attributes ?? {};
  const specs = Object.entries(attributes).filter(([key]) => ![...MATERIAL_KEYS, ...CARE_KEYS].includes(key)).map(([key, value]) => [ATTRIBUTE_LABELS[key] ?? key, displayAttribute(value)]);
  const material = MATERIAL_KEYS.map((key) => attributes[key]).find((value) => value != null);
  const care = CARE_KEYS.map((key) => attributes[key]).find((value) => value != null);
  const activeSizes = [...new Set(product.variants.filter((v) => v.status === 'ACTIVE').map((v) => v.size))].sort((a, b) => a - b);
  const general = [
    ['Thương hiệu', product.brand],
    ['Danh mục', category.name],
    ['Giới tính', GENDER_LABEL[product.gender]],
    ['Size có sẵn', activeSizes.length ? `EU ${activeSizes[0]} – ${activeSizes[activeSizes.length - 1]}` : '—'],
    ['Màu sắc', [...new Set(product.variants.filter((v) => v.status === 'ACTIVE').map((v) => v.color))].join(', ')],
  ];

  return (
    <div className="container-shop py-6 lg:py-10">
      <Breadcrumb
        items={[
          { label: 'Trang chủ', to: '/' },
          { label: 'Sản phẩm', to: '/products' },
          { label: category.name, to: `/categories/${category._id}` },
          { label: product.name },
        ]}
      />

      <div className="mt-5 grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <ProductGallery images={product.images} name={product.name} />
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">{product.brand}</span>
            <span className="text-line">•</span>
            <Badge tone="beige" size="sm">{GENDER_LABEL[product.gender]}</Badge>
            <Link to={`/categories/${category._id}`}>
              <Badge tone="mint" size="sm">{category.name}</Badge>
            </Link>
          </div>
          <h1 className="mt-3 font-display text-[30px] leading-tight font-semibold text-ink sm:text-[36px]">{product.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <a href="#reviews" className="flex items-center gap-2 hover:text-primary">
              <RatingStars value={rating.average} size={15} />
              <span className="font-semibold tabular-nums">{rating.count ? rating.average.toFixed(1) : '—'}</span>
              <span className="text-muted underline-offset-4 hover:underline">({rating.count} đánh giá)</span>
            </a>
            <span className="text-muted">Đã bán {sold}</span>
          </div>
          <p className="mt-5 font-display text-[30px] font-semibold text-primary tabular-nums">{formatVND(product.price)}</p>
          <p className="mt-4 text-[15px] leading-relaxed text-ink/80">{product.description}</p>

          <div className="my-6 h-px bg-line" />

          <VariantSelector variants={product.variants} color={color} size={size} onColor={onColor} onSize={onSize} sizeError={sizeError} />

          <div className="mt-6 rounded-card bg-cream px-4 py-3.5 text-sm">
            {variant ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted">
                  SKU: <span className="font-mono font-semibold text-ink">{variant.sku}</span>
                </span>
                <span className={cn('flex items-center gap-1.5 font-semibold', stock <= 0 ? 'text-danger' : stock <= LOW_STOCK_THRESHOLD ? 'text-warning' : 'text-success')}>
                  <span className={cn('h-2 w-2 rounded-full', stock <= 0 ? 'bg-danger' : stock <= LOW_STOCK_THRESHOLD ? 'bg-[#d08a1f]' : 'bg-success')} />
                  {stock <= 0 ? 'Hết hàng' : stock <= LOW_STOCK_THRESHOLD ? `Chỉ còn ${stock} sản phẩm` : `Còn ${stock} sản phẩm`}
                </span>
              </div>
            ) : totalActiveStock === 0 ? (
              <span className="font-semibold text-danger">Sản phẩm tạm hết hàng ở tất cả phân loại.</span>
            ) : (
              <span className="text-muted">Chọn màu sắc và size để xem mã SKU và số lượng còn lại.</span>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-ink">Số lượng</span>
              <QuantityStepper value={qty} onChange={setQty} max={Math.max(1, stock)} disabled={!variant || stock <= 0} />
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Button size="lg" icon={<ShoppingBag size={18} />} loading={adding === 'add'} disabled={isAdmin || authLoading || cart.busy || totalActiveStock === 0 || (!!variant && stock <= 0)} onClick={() => add('add')}>
              Thêm vào giỏ hàng
            </Button>
            <Button size="lg" variant="secondary" icon={<Zap size={18} />} loading={adding === 'buy'} disabled={isAdmin || authLoading || cart.busy || totalActiveStock === 0 || (!!variant && stock <= 0)} onClick={() => add('buy')}>
              Mua ngay
            </Button>
          </div>

          {isAdmin && <p className="mt-2 text-xs text-muted">Tài khoản quản trị không thể mua hàng.</p>}

          <ul className="mt-7 grid gap-3 rounded-card border border-line p-4 text-sm sm:grid-cols-3 sm:p-5">
            <li className="flex items-start gap-2.5">
              <Truck size={18} className="mt-0.5 shrink-0 text-primary" />
              <span>
                <span className="block font-semibold">Giao toàn quốc</span>
                <span className="text-[13px] text-muted">Phí đồng giá {formatVND(SHIPPING_FEE)}</span>
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <HandCoins size={18} className="mt-0.5 shrink-0 text-primary" />
              <span>
                <span className="block font-semibold">Thanh toán COD</span>
                <span className="text-[13px] text-muted">Trả tiền khi nhận hàng</span>
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-primary" />
              <span>
                <span className="block font-semibold">Chính hãng</span>
                <span className="text-[13px] text-muted">Cam kết 100%</span>
              </span>
            </li>
          </ul>
        </div>
      </div>

      <section className="mt-14 lg:mt-20">
        <Tabs
          label="Thông tin sản phẩm"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'desc', label: 'Mô tả sản phẩm' },
            { id: 'specs', label: 'Thông số kỹ thuật' },
            { id: 'care', label: 'Chất liệu & bảo quản' },
          ]}
        />
        <div className="card mt-6 p-6 sm:p-8" role="tabpanel">
          {tab === 'desc' && (
            <div className="grid gap-8 md:grid-cols-[1.4fr_1fr]">
              <div className="space-y-4 text-[15px] leading-relaxed text-ink/85">
                <h3 className="font-display text-2xl font-semibold text-ink">{product.name}</h3>
                <p>{product.description}</p>
                <p>{category.description}</p>
              </div>
              <div className="rounded-card bg-brand-gradient-soft p-5">
                <p className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <Sparkles size={16} /> Điểm nổi bật
                </p>
                <ul className="mt-3 space-y-2.5 text-sm text-ink">
                  {specs.slice(0, 4).map(([k, v]) => (
                    <li key={k} className="flex gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <span>
                        <span className="font-semibold">{k}:</span> {v}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {tab === 'specs' && (
            <div className="grid gap-6 md:grid-cols-2">
              <dl className="divide-y divide-line-soft">
                <p className="pb-3 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Thông tin chung</p>
                {general.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[150px_1fr] gap-4 py-3 text-sm">
                    <dt className="text-muted">{k}</dt>
                    <dd className="font-medium text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
              <dl className="divide-y divide-line-soft">
                <p className="pb-3 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Đặc tính {category.name.toLowerCase()}</p>
                {specs.length ? (
                  specs.map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[150px_1fr] gap-4 py-3 text-sm">
                      <dt className="text-muted">{k}</dt>
                      <dd className="font-medium text-ink">{v}</dd>
                    </div>
                  ))
                ) : (
                  <p className="py-3 text-sm text-muted">Chưa có thông số bổ sung.</p>
                )}
              </dl>
            </div>
          )}
          {tab === 'care' && (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-card bg-cream p-5">
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <Sparkles size={17} className="text-primary" /> Chất liệu
                </p>
                <p className="mt-2 text-sm leading-relaxed text-ink/80">{material != null ? displayAttribute(material) : 'Đang cập nhật.'}</p>
              </div>
              <div className="rounded-card bg-cream p-5">
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <Droplets size={17} className="text-primary" /> Hướng dẫn bảo quản
                </p>
                <p className="mt-2 text-sm leading-relaxed text-ink/80">{care != null ? displayAttribute(care) : 'Đang cập nhật.'}</p>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="mt-14 lg:mt-20">
        <ReviewSection key={product._id} onChanged={detail.reload} product={{ _id: product._id, name: product.name, image: product.images[0] ?? '' }} />
      </div>

      {(related.loading || related.error || related.data?.length > 0) && (
        <section className="mt-16 lg:mt-20">
          <SectionHeading eyebrow="Gợi ý" title="Có thể bạn cũng thích" link={{ to: `/categories/${category._id}`, label: `Xem thêm ${category.name}` }} />
          <ProductGrid products={related.data} loading={related.loading} error={related.error} onRetry={related.reload} skeletons={4} />
        </section>
      )}
    </div>
  );
}
