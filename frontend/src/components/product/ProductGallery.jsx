import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, resolveImage, handleImageError } from '@/utils/format';
function buildViews(images) {
  const paths = images?.length ? images : [''];
  return paths.map((src, index) => ({ src, label: 'Ảnh ' + (index + 1) }));
}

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
            <img src={resolveImage(v.src)} onError={handleImageError} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      <div className="relative flex-1">
        <div
          className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-card bg-cream"
          onMouseMove={onMove}
          onMouseLeave={() => setZoom(null)}
        >
          <div className="h-full w-full transition-transform duration-300">
            <img
              key={index}
              src={resolveImage(current.src)} onError={handleImageError}
              alt={`${name} – ${current.label}`}
              className="h-full w-full animate-fade-in object-cover transition-transform duration-200"
              style={zoom ? { transform: 'scale(1.6)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
            />
          </div>
          <span className="absolute bottom-4 left-4 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-ink backdrop-blur">
            {Math.min(index + 1, views.length)} / {views.length} · {current.label}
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
