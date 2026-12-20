export function formatVND(value) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

export function formatNumber(value) {
  return new Intl.NumberFormat('vi-VN').format(value);
}

export function formatCompactVND(value) {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace('.', ',')} tỷ`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

const pad = (n) => String(n).padStart(2, '0');

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())} · ${formatDate(iso)}`;
}

export function toDateInput(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function initials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function shortId(id) {
  return `#${id.slice(-6).toUpperCase()}`;
}

export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

const placeholderSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
  <rect width="480" height="360" fill="#f3f0ea"/>
  <text x="240" y="180" text-anchor="middle" dominant-baseline="middle"
        font-family="sans-serif" font-size="21" fill="#42564b">Ảnh đang cập nhật</text>
</svg>`;
export const IMAGE_PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(placeholderSvg)}`;

/** Resolve backend uploads, static frontend assets and missing paths. */
export function resolveImage(src) {
  if (typeof src !== 'string' || !src.trim()) return IMAGE_PLACEHOLDER;
  if (/^(https?:|data:|blob:)/.test(src)) return src;
  if (src.startsWith('/uploads/')) {
    if (!/^\/uploads\/products\/[a-z0-9][a-z0-9._-]*\.(jpe?g|png|webp)$/i.test(src) || src.includes('..')) return IMAGE_PLACEHOLDER;
    const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/+$/, '');
    return `${apiBase.replace(/\/api$/, '')}${src}`;
  }
  if (/^\/images\/sp\d{3}-(front|side)\.jpg$/.test(src)) return IMAGE_PLACEHOLDER;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}${src.startsWith('/') ? src : `/${src}`}`;
}

/** Use as an img onError handler when loading a remote or stored image fails. */
export function handleImageError(event) {
  const image = event.currentTarget;
  if (image.getAttribute('src') !== IMAGE_PLACEHOLDER) image.src = IMAGE_PLACEHOLDER;
}

export function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}
