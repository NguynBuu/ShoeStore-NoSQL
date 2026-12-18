import { useId, useState } from 'react';
import { AlertCircle, Check, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/utils/format';
export function FormField({ label, htmlFor, error, hint, required, aside, className, children }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {(label || aside) && (
        <div className="flex items-baseline justify-between gap-2">
          {label && (
            <label htmlFor={htmlFor} className="label">
              {label}
              {required && <span className="ml-0.5 text-danger">*</span>}
            </label>
          )}
          {aside}
        </div>
      )}
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="flex items-start gap-1.5 text-[13px] leading-snug text-danger">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] leading-snug text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
export function TextField({ label, error, hint, icon, right, aside, className, inputClassName, compact, id, required, ...props }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FormField label={label} htmlFor={fieldId} error={error} hint={hint} required={required} aside={aside} className={className}>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">{icon}</span>}
        <input
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          aria-required={required || undefined}
          className={cn('input', compact && 'input-sm', !!icon && 'pl-10', !!right && 'pr-11', inputClassName)}
          {...props}
        />
        {right && <span className="absolute top-1/2 right-2 -translate-y-1/2">{right}</span>}
      </div>
    </FormField>
  );
}

export function PasswordField(props) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      {...props}
      type={show ? 'text' : 'password'}
      right={
        <button
          type="button"
          disabled={props.disabled}
          onClick={() => setShow((s) => !s)}
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-cream hover:text-ink"
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={show}
        >
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      }
    />
  );
}
export function SelectField({ label, error, hint, options, placeholder, compact, className, selectClassName, id, required, ...props }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FormField label={label} htmlFor={fieldId} error={error} hint={hint} required={required} className={className}>
      <select
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={cn('input', compact && 'input-sm', selectClassName)}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </FormField>
  );
}
export function TextareaField({ label, error, hint, showCount, maxLength, value, className, id, required, ...props }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const length = String(value ?? '').length;
  return (
    <FormField
      label={label}
      htmlFor={fieldId}
      error={error}
      hint={hint}
      required={required}
      className={className}
      aside={
        showCount && maxLength ? (
          <span className={cn('text-xs tabular-nums', length > maxLength ? 'text-danger' : 'text-muted')}>
            {length}/{maxLength}
          </span>
        ) : undefined
      }
    >
      <textarea
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className="input"
        value={value}
        maxLength={maxLength}
        {...props}
      />
    </FormField>
  );
}
export function Checkbox({ checked, onChange, label, count, disabled }) {
  return (
    <label className={cn('group flex cursor-pointer items-center gap-2.5 py-1 text-sm', disabled && 'cursor-not-allowed opacity-50')}>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        className={cn(
          'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40',
          checked ? 'border-primary bg-primary text-white' : 'border-[#cfc8be] bg-white group-hover:border-primary',
        )}
      >
        {checked && <Check size={13} strokeWidth={3} />}
      </span>
      <span className="flex-1 text-ink">{label}</span>
      {count !== undefined && <span className="text-xs text-muted tabular-nums">{count}</span>}
    </label>
  );
}
export function Switch({ checked, onChange, label, description, disabled, size = 'md' }) {
  const small = size === 'sm';
  return (
    <label className={cn('inline-flex cursor-pointer items-start gap-3', disabled && 'cursor-not-allowed opacity-50')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative shrink-0 rounded-full transition-colors',
          small ? 'mt-0.5 h-5 w-9' : 'h-6 w-11',
          checked ? 'bg-primary' : 'bg-[#d9d3ca]',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 rounded-full bg-white shadow-sm transition-transform',
            small ? 'h-4 w-4' : 'h-5 w-5',
            checked && (small ? 'translate-x-4' : 'translate-x-5'),
          )}
        />
      </button>
      {(label || description) && (
        <span>
          {label && <span className="block text-sm font-semibold text-ink">{label}</span>}
          {description && <span className="block text-[13px] text-muted">{description}</span>}
        </span>
      )}
    </label>
  );
}
