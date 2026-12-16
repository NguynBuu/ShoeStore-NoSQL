import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '@/utils/format';
const ToastContext = createContext(null);

const STYLES = {
  success: { icon: CheckCircle2, accent: 'bg-success', iconColor: 'text-success' },
  error: { icon: XCircle, accent: 'bg-danger', iconColor: 'text-danger' },
  info: { icon: Info, accent: 'bg-info', iconColor: 'text-info' },
  warning: { icon: AlertTriangle, accent: 'bg-warning', iconColor: 'text-warning' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const seq = useRef(0);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (type, title, description) => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-3), { id, type, title, description }]);
      setTimeout(() => dismiss(id), type === 'error' ? 5200 : 3600);
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      success: (t, d) => push('success', t, d),
      error: (t, d) => push('error', t, d),
      info: (t, d) => push('info', t, d),
      warning: (t, d) => push('warning', t, d),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-4 z-[100] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:items-end"
      >
        {toasts.map((t) => {
          const s = STYLES[t.type];
          const Icon = s.icon;
          return (
            <div
              key={t.id}
              role={t.type === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto relative flex w-full max-w-[380px] animate-toast items-start gap-3 overflow-hidden rounded-[14px] border border-line bg-white py-3.5 pr-10 pl-4 shadow-lift"
            >
              <span className={cn('absolute inset-y-0 left-0 w-1', s.accent)} />
              <Icon size={20} className={cn('mt-0.5 shrink-0', s.iconColor)} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 text-[13px] leading-snug text-muted">{t.description}</p>}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                className="absolute top-2.5 right-2.5 rounded-full p-1 text-muted transition hover:bg-cream hover:text-ink"
                aria-label="Đóng thông báo"
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
