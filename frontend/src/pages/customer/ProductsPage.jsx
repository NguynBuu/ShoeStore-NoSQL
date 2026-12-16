import { useDocumentTitle } from '@/hooks/useAsync';
import Breadcrumb from '@/components/ui/Breadcrumb';
import ProductCatalog from '@/components/product/ProductCatalog';

export default function ProductsPage() {
  useDocumentTitle('Sản phẩm');
  return (
    <div className="container-shop py-8 lg:py-10">
      <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Sản phẩm' }]} />
      <div className="mt-4 mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[36px] leading-tight font-semibold sm:text-[42px]">Tất cả sản phẩm</h1>
          <p className="mt-2 max-w-xl text-[15px] text-muted">Giày chính hãng cho nam và nữ — lọc theo thương hiệu, size, màu sắc và khoảng giá phù hợp với bạn.</p>
        </div>
      </div>
      <ProductCatalog />
    </div>
  );
}
