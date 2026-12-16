import { Link } from 'react-router';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/format';
export function buttonClass(variant = 'primary', size = 'md', extra) {
  return cn('btn', `btn-${variant}`, size !== 'md' && `btn-${size}`, extra);
}

export function Spinner({ className, size = 16 }) {
  return <Loader2 size={size} className={cn('animate-spin', className)} aria-hidden />;
}
export default function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  iconRight,
  block,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, cn(block && 'w-full', className))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={size === 'sm' ? 14 : 16} /> : icon}
      {children}
      {!loading && iconRight}
    </button>
  );
}
export function LinkButton({ variant = 'primary', size = 'md', icon, iconRight, block, className, children, ...rest }) {
  return (
    <Link className={buttonClass(variant, size, cn(block && 'w-full', className))} {...rest}>
      {icon}
      {children}
      {iconRight}
    </Link>
  );
}
export function IconButton({ label, icon, variant = 'ghost', size = 'md', loading, className, type = 'button', disabled, ...rest }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={buttonClass(variant, size, cn('btn-icon', className))}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Spinner size={14} /> : icon}
    </button>
  );
}
