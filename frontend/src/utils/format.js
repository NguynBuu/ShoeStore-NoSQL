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

/** Resolve stored image paths against the deployment base URL. */
export function resolveImage(src) {
  if (!src) return '';
  if (/^(https?:|data:|blob:)/.test(src)) return src;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}${src.startsWith('/') ? src : `/${src}`}`;
}

export function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}
