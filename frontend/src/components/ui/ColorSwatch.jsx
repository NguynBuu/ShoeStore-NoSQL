import { COLOR_SWATCH } from '@/constants';
import { cn } from '@/utils/format';

export default function ColorSwatch({ color, size = 16, className }) {
  const colors = COLOR_SWATCH[color] ?? ['#d9d3ca'];
  const background = colors.length > 1 ? `linear-gradient(135deg, ${colors[0]} 0 50%, ${colors[1]} 50% 100%)` : colors[0];
  return (
    <span
      aria-hidden
      className={cn('inline-block shrink-0 rounded-full ring-1 ring-black/10 ring-inset', className)}
      style={{ width: size, height: size, background }}
    />
  );
}
