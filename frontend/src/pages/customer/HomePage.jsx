import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, ChevronLeft, ChevronRight, HandCoins, Headset, ShieldCheck, Truck } from 'lucide-react';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { productService } from '@/services/productService';
import { cn, formatVND, resolveImage, handleImageError } from '@/utils/format';
import { SHIPPING_FEE, STORE } from '@/constants';
import { ProductGrid } from '@/components/product/ProductCard';
import SectionHeading from '@/components/product/SectionHeading';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';

const SLIDES = [
  {
    eyebrow: 'Bộ sưu tập Sneaker 2026',
    title: 'Phong cách bắt đầu từ mỗi bước chân',
    text: 'Những đôi sneaker tối giản với chất liệu cao cấp, đồng hành cùng bạn từ phố phường đến công sở.',
    image: '/images/hero/hero-1.jpg',
    cta: { label: 'Khám phá ngay', to: '/products' },
    chip: 'Sneaker trắng tối giản',
  },
  {
    eyebrow: 'Dành cho nàng',
    title: 'Nữ tính, thanh lịch trong từng đường nét',
    text: 'Giày cao gót và búp bê mềm mại với gam màu pastel dịu dàng — tôn dáng mà vẫn êm ái suốt ngày dài.',
    image: '/images/hero/hero-2.jpg',
    cta: { label: 'Khám phá ngay', to: '/products?gender=FEMALE' },
    chip: 'Cao gót & búp bê',
  },
  {
    eyebrow: 'Giày da & Boots',
    title: 'Lịch lãm cho những bước đi tự tin',
    text: 'Giày da thủ công và boots da lộn bền bỉ theo thời gian — điểm nhấn tinh tế cho phong cách của bạn.',
    image: '/images/hero/hero-3.jpg',
    cta: { label: 'Khám phá ngay', to: '/products?gender=MALE' },
    chip: 'Da thật, hoàn thiện thủ công',
  },
];

const TILE_BG = ['bg-mint', 'bg-beige', 'bg-blush', 'bg-sage', 'bg-[#f3e6dc]', 'bg-[#e3eee9]'];

function Hero() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 6500);
    return () => clearInterval(t);
  }, [paused]);
  const go = (d) => setIndex((i) => (i + d + SLIDES.length) % SLIDES.length);
  const s = SLIDES[index];

  return (
    <section className="container-shop pt-5 lg:pt-6" aria-roledescription="carousel" aria-label="Banner nổi bật">
      <div
        className="relative overflow-hidden rounded-[24px] bg-brand-gradient"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        <div className="pointer-events-none absolute -top-24 -left-16 h-72 w-72 rounded-full bg-white/30 blur-3xl" aria-hidden />
        <div className="grid items-center gap-6 p-6 sm:p-10 lg:h-[430px] lg:grid-cols-[1.02fr_1fr] lg:gap-10 lg:py-0 lg:pr-6 lg:pl-14">
          <div key={index} className="relative z-10 animate-fade-up py-2" aria-live="polite">
            <p className="eyebrow">{s.eyebrow}</p>
            <h1 className="mt-4 font-display text-[38px] leading-[1.08] font-bold text-ink sm:text-[48px] xl:text-[58px]">{s.title}</h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink/75 sm:text-base">{s.text}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <LinkButton to={s.cta.to} size="lg" iconRight={<ArrowRight size={18} />}>
                {s.cta.label}
              </LinkButton>
              <Link to="/categories" className="btn btn-lg border-primary/25 bg-white/50 text-primary hover:bg-white/80">
                Xem danh mục
              </Link>
            </div>
          </div>
          <div className="relative h-[260px] sm:h-[340px] lg:h-[386px]">
            {SLIDES.map((sl, i) => (
              <img
                key={sl.image}
                src={resolveImage(sl.image)}
                alt={i === index ? sl.chip : ''}
                className={cn(
                  'absolute inset-0 h-full w-full rounded-[20px] object-cover shadow-[0_30px_60px_-30px_rgba(48,76,69,0.45)] transition-all duration-700',
                  i === index ? 'scale-100 opacity-100' : 'scale-[1.03] opacity-0',
                )}
              />
            ))}
            <span className="absolute bottom-10 left-4 rounded-full bg-white/90 px-4 py-2 text-[13px] font-semibold text-primary shadow-soft backdrop-blur sm:bottom-4">{s.chip}</span>
          </div>
        </div>
        <div className="absolute right-6 bottom-5 z-10 flex items-center gap-3">
          <button onClick={() => go(-1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/70 text-primary transition hover:bg-white" aria-label="Slide trước">
            <ChevronLeft size={18} />
          </button>
          <div className="flex gap-1.5">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                onClick={() => setIndex(i)}
                aria-label={`Chuyển đến slide ${i + 1}`}
                aria-current={i === index}
                className={cn('h-2 rounded-full transition-all', i === index ? 'w-7 bg-primary' : 'w-2 bg-primary/30 hover:bg-primary/50')}
              />
            ))}
          </div>
          <button onClick={() => go(1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/70 text-primary transition hover:bg-white" aria-label="Slide tiếp theo">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}

const BENEFITS = [
  { icon: ShieldCheck, title: 'Chính hãng 100%', text: 'Sản phẩm nhập trực tiếp từ thương hiệu và nhà phân phối chính thức.' },
  { icon: Truck, title: 'Giao hàng toàn quốc', text: `Phí vận chuyển đồng giá ${formatVND(SHIPPING_FEE)} cho mọi đơn hàng.` },
  { icon: HandCoins, title: 'Thanh toán khi nhận', text: 'Kiểm tra sản phẩm và thanh toán tiền mặt khi nhận hàng (COD).' },
  { icon: Headset, title: 'Tư vấn chọn size', text: `Gọi ${STORE.hotline} để được hỗ trợ chọn size phù hợp nhất.` },
];

export default function HomePage() {
  useDocumentTitle('');
  const home = useAsync((signal) => productService.home(signal), []);
  const options = useAsync((signal) => productService.filterOptions(signal), []);
  const categories = home.data?.categories;
  const sizes = options.data?.sizes ?? [];

  return (
    <div>
      <Hero />

      <section className="container-shop mt-16 lg:mt-20">
        <SectionHeading eyebrow="Danh mục" title="Mua sắm theo phong cách" link={{ to: '/categories', label: 'Tất cả danh mục' }} />
        {home.error ? <ErrorState message={home.error.message} onRetry={home.reload} /> : !home.loading && !categories?.length ? <EmptyState title="Chưa có danh mục" compact /> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-6 lg:gap-6">
          {home.loading
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] rounded-card" />)
            : categories?.map((c, i) => (
                <Link
                  key={c._id}
                  to={`/categories/${c._id}`}
                  className={cn('group relative flex aspect-[4/5] flex-col overflow-hidden rounded-card p-4 transition duration-300 hover:-translate-y-1 hover:shadow-lift', TILE_BG[i % TILE_BG.length])}
                >
                  <div className="relative z-10">
                    <h3 className="text-base font-semibold text-ink">{c.name}</h3>
                    <p className="mt-0.5 text-xs text-ink/60">{c.productCount} sản phẩm</p>
                  </div>
                  {c.cover && (
                    <img
                      src={resolveImage(c.cover)} onError={handleImageError}
                      alt=""
                      className="absolute inset-x-0 bottom-0 h-[72%] w-full object-cover mix-blend-multiply transition duration-500 group-hover:scale-105"
                    />
                  )}
                  <span className="absolute right-3 bottom-3 z-10 flex h-8 w-8 translate-y-1 items-center justify-center rounded-full bg-white text-primary opacity-0 shadow-soft transition group-hover:translate-y-0 group-hover:opacity-100">
                    <ArrowRight size={15} />
                  </span>
                </Link>
              ))}
        </div>)}
      </section>

      <section className="container-shop mt-16 lg:mt-20">
        <SectionHeading eyebrow="Được yêu thích" title="Sản phẩm nổi bật" description="Những thiết kế được khách hàng ShoeStore đánh giá cao nhất." link={{ to: '/products?collection=featured', label: 'Xem tất cả' }} />
        <ProductGrid products={home.data?.featured} loading={home.loading} error={home.error} onRetry={home.reload} skeletons={4} />
      </section>

      <section className="container-shop mt-16 lg:mt-20">
        <div className="grid overflow-hidden rounded-[24px] bg-brand-gradient md:grid-cols-[1fr_1.1fr]">
          <div className="relative h-64 md:h-auto">
            <img src={resolveImage('/images/hero/auth.jpg')} alt="Người mẫu mang giày sneaker trắng" className="absolute inset-0 h-full w-full object-cover object-[50%_70%]" />
          </div>
          <div className="p-8 sm:p-12 lg:p-16">
            <p className="eyebrow">Êm ái mỗi ngày</p>
            <h2 className="mt-3 font-display text-[30px] leading-tight font-semibold text-ink sm:text-[38px]">Nhẹ nhàng trên từng sải bước, tự tin trên mọi hành trình</h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink/75">
              Từ đế đệm công nghệ của giày thể thao đến lớp lót da mềm của giày búp bê — mỗi đôi giày tại ShoeStore đều được chọn lọc để mang lại cảm giác thoải mái suốt ngày dài.
            </p>
            <div className="mt-7 grid max-w-md grid-cols-3 gap-4 border-t border-primary/15 pt-6">
              <div>
                <p className="font-display text-[28px] font-semibold text-primary">{options.data?.brands.length ?? '—'}</p>
                <p className="text-xs text-ink/70">Thương hiệu</p>
              </div>
              <div>
                <p className="font-display text-[28px] font-semibold text-primary">{sizes.length ? Math.min(...sizes) + '–' + Math.max(...sizes) : '—'}</p>
                <p className="text-xs text-ink/70">Size EU</p>
              </div>
              <div>
                <p className="font-display text-[28px] font-semibold text-primary">COD</p>
                <p className="text-xs text-ink/70">Toàn quốc</p>
              </div>
            </div>
            {options.error && <p className="mt-2 text-xs text-danger">{options.error.message} <button className="underline" onClick={options.reload}>Thử lại</button></p>}
            <LinkButton to="/products?inStock=1" className="mt-8" iconRight={<ArrowRight size={17} />}>
              Mua sắm ngay
            </LinkButton>
          </div>
        </div>
      </section>

      <section className="container-shop mt-16 lg:mt-20">
        <SectionHeading eyebrow="Mới cập nhật" title="Hàng mới về" description="Những mẫu giày vừa cập bến ShoeStore trong mùa này." link={{ to: '/products?collection=new-arrivals', label: 'Xem hàng mới' }} />
        <ProductGrid products={home.data?.newArrivals} loading={home.loading} error={home.error} onRetry={home.reload} skeletons={4} />
      </section>

      <section className="container-shop mt-16 lg:mt-20">
        <SectionHeading eyebrow="Bán chạy" title="Sản phẩm bán chạy" description="Được tính từ số lượng bán ra trong các đơn hàng đã hoàn thành." link={{ to: '/products?collection=best-sellers', label: 'Khám phá thêm' }} />
        <ProductGrid products={home.data?.bestSellers} loading={home.loading} error={home.error} onRetry={home.reload} skeletons={4} />
      </section>

      <section className="container-shop mt-16 lg:mt-20">
        <div className="grid gap-4 rounded-[20px] border border-line bg-white p-6 sm:grid-cols-2 sm:p-8 lg:grid-cols-4 lg:gap-8">
          {BENEFITS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mint text-primary">
                <Icon size={22} strokeWidth={1.8} />
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
