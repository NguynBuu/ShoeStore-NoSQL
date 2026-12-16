import { Link } from 'react-router';
import { cn } from '@/utils/format';

export default function Logo({ to = '/', className, sub }) {
  return (
    <Link to={to} className={cn('group inline-flex flex-col leading-none', className)} aria-label="ShoeStore – Trang chủ">
      <span className="font-display text-[26px] font-semibold tracking-tight text-primary transition group-hover:text-primary-hover">
        Shoe<span className="italic">Store</span>
      </span>
      {sub && <span className="mt-1 text-[10px] font-semibold tracking-[0.28em] text-muted uppercase">{sub}</span>}
    </Link>
  );
}
