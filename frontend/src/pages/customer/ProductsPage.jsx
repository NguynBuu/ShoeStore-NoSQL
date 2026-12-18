import { useSearchParams } from 'react-router';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { productService } from '@/services/productService';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { LinkButton } from '@/components/ui/Button';
import ProductCatalog from '@/components/product/ProductCatalog';
import { ProductGrid } from '@/components/product/ProductCard';

const collections = {
  'new-arrivals': { title: 'Hàng mới về', load: productService.newArrivals },
  featured: { title: 'Sản phẩm nổi bật', load: productService.featured },
  'best-sellers': { title: 'Sản phẩm bán chạy', load: productService.bestSellers },
};

function Collection({ item }) {
  const result = useAsync((signal) => item.load(24, signal), [item.title]);
  return (
    <>
      <ProductGrid products={result.data} loading={result.loading} error={result.error} onRetry={result.reload} />
      <div className="mt-8 text-center"><LinkButton to="/products" variant="outline">Xem và lọc tất cả sản phẩm</LinkButton></div>
    </>
  );
}

export default function ProductsPage() {
  const [params] = useSearchParams();
  const item = Object.hasOwn(collections, params.get('collection')) ? collections[params.get('collection')] : null;
  const title = item?.title ?? 'Tất cả sản phẩm';
  useDocumentTitle(title);
  return (
    <div className="container-shop py-8 lg:py-10">
      <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Sản phẩm', to: item ? '/products' : undefined }, ...(item ? [{ label: title }] : [])]} />
      <div className="mt-4 mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[36px] leading-tight font-semibold sm:text-[42px]">{title}</h1>
          <p className="mt-2 max-w-xl text-[15px] text-muted">{item ? 'Khám phá các sản phẩm được ShoeStore tuyển chọn.' : 'Giày chính hãng cho nam và nữ — lọc theo thương hiệu, size, màu sắc và khoảng giá phù hợp với bạn.'}</p>
        </div>
      </div>
      {item ? <Collection key={item.title} item={item} /> : <ProductCatalog />}
    </div>
  );
}
