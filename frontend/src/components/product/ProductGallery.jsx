import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, resolveImage } from '@/utils/format';
/** When a product has a single photo, add presentational close-up and reverse views of it. */
function buildViews(images) {
  if (images.length >= 2) return images.map((src, i) => ({ src, label: `Ảnh ${i + 1}` }));
  const src = images[0] ?? '';
  return [
    { src, label: 'Toàn cảnh' },
    { src, style: 'detail', label: 'Cận cảnh chất liệu' },
    { src, style: 'mirror', label: 'Góc nhìn đối diện' },
  ];
}

const viewClass = (style) =>
  style === 'detail' ? 'scale-[1.9] origin-[38%_58%]' : style === 'mirror' ? '-scale-x-100' : '';

export default function ProductGallery({ images, name }) {
  const views = buildViews(images);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(null);
  const current = views[Math.min(index, views.length - 1)];
  const go = (d) => setIndex((i) => (i + d + views.length) % views.length);
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row md:gap-4">
      <div className="scrollbar-thin flex gap-2.5 overflow-x-auto md:w-[84px] md:flex-col md:overflow-visible" role="tablist" aria-label="Ảnh sản phẩm">
        {views.map((v, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={i === index}
            aria-label={v.label}
            onClick={() => setIndex(i)}
            className={cn(
              'relative aspect-square w-[72px] shrink-0 overflow-hidden rounded-xl bg-cream ring-1 transition md:w-full',
              i === index ? 'ring-2 ring-primary' : 'ring-line hover:ring-[#cfc6ba]',
            )}
          >
            <img src={resolveImage(v.src)} alt="" className={cn('h-full w-full object-cover', viewClass(v.style))} />
          </button>
        ))}
      </div>
      <div className="relative flex-1">
        <div
          className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-card bg-cream"
          onMouseMove={onMove}
          onMouseLeave={() => setZoom(null)}
        >
          <div className={cn('h-full w-full transition-transform duration-300', viewClass(current.style))}>
            <img
              key={index}
              src={resolveImage(current.src)}
              alt={`${name} – ${current.label}`}
              className="h-full w-full animate-fade-in object-cover transition-transform duration-200"
              style={zoom ? { transform: 'scale(1.6)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
            />
          </div>
          <span className="absolute bottom-4 left-4 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-ink backdrop-blur">
            {index + 1} / {views.length} · {current.label}
          </span>
        </div>
        {views.length > 1 && (
          <>
            <button
              onClick={() => go(-1)}
              className="absolute top-1/2 left-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-soft transition hover:bg-white"
              aria-label="Ảnh trước"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={() => go(1)}
              className="absolute top-1/2 right-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-soft transition hover:bg-white"
              aria-label="Ảnh tiếp theo"
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
