import { Footprints } from 'lucide-react';
import { LinkButton } from '@/components/ui/Button';
import { useDocumentTitle } from '@/hooks/useAsync';

export default function NotFoundPage() {
  useDocumentTitle('Không tìm thấy trang');
  return (
    <div className="container-shop py-20">
      <div className="mx-auto max-w-lg rounded-[24px] bg-brand-gradient p-10 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-primary shadow-soft">
          <Footprints size={28} />
        </span>
        <p className="mt-6 font-display text-[64px] leading-none font-bold text-primary">404</p>
        <h1 className="mt-3 text-xl font-semibold">Lạc bước mất rồi!</h1>
        <p className="mt-2 text-sm text-ink/75">Trang bạn tìm không tồn tại hoặc đã được di chuyển.</p>
        <div className="mt-6 flex justify-center gap-3">
          <LinkButton to="/">Về trang chủ</LinkButton>
          <LinkButton to="/products" variant="outline">
            Xem sản phẩm
          </LinkButton>
        </div>
      </div>
    </div>
  );
}
