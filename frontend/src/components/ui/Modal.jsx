import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { cn } from '@/utils/format';
import Button from './Button';
import { TextareaField } from './Field';
const WIDTH = { sm: 'max-w-[420px]', md: 'max-w-[560px]', lg: 'max-w-[760px]', xl: 'max-w-[960px]' };

export default function Modal({ open, onClose, title, description, children, footer, size = 'md', dismissible = true }) {
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const first = panelRef.current?.querySelector('[data-autofocus], input, textarea, select, button:not([data-close])');
      (first ?? panelRef.current)?.focus();
    }, 30);
    const onKey = (e) => {
      if (e.key === 'Escape' && dismissible) closeRef.current();
      if (e.key === 'Tab' && panelRef.current) {
        const nodes = panelRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, dismissible]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-[#1f2a26]/40 backdrop-blur-[2px]" onClick={() => dismissible && onClose()} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92vh] w-full animate-scale-in flex-col rounded-t-[20px] bg-white shadow-lift outline-none sm:rounded-[18px]',
          WIDTH[size],
        )}
      >
        {(title || dismissible) && (
          <div className="flex items-start justify-between gap-4 border-b border-line-soft px-5 pt-5 pb-4 sm:px-6">
            <div className="min-w-0">
              {title && <h2 className="text-lg font-semibold text-ink">{title}</h2>}
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            {dismissible && (
              <button
                data-close
                onClick={onClose}
                className="-mt-1 -mr-1 rounded-full p-2 text-muted transition hover:bg-cream hover:text-ink"
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2.5 border-t border-line-soft px-5 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy bỏ',
  tone = 'primary',
  loading,
  reason,
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setText('');
      setError('');
    }
  }, [open]);

  const submit = () => {
    if (reason?.required && !text.trim()) {
      setError('Vui lòng nhập lý do');
      return;
    }
    onConfirm(reason ? text.trim() : undefined);
  };

  return (
    <Modal
      open={open}
      onClose={() => !loading && onClose()}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={submit} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-4">
        <span
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
            tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-mint text-primary',
          )}
        >
          <AlertTriangle size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
          {message && <div className="mt-1.5 text-sm leading-relaxed text-muted">{message}</div>}
        </div>
      </div>
      {reason && (
        <div className="mt-5 space-y-3">
          {reason.presets && (
            <div className="flex flex-wrap gap-2">
              {reason.presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setText(p);
                    setError('');
                  }}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-left text-[13px] transition',
                    text === p ? 'border-primary bg-mint text-primary' : 'border-line text-ink hover:border-primary',
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
          <TextareaField
            label={reason.label}
            required={reason.required}
            placeholder={reason.placeholder}
            value={text}
            maxLength={250}
            showCount
            rows={3}
            error={error}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
          />
        </div>
      )}
    </Modal>
  );
}
