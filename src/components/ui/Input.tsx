import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

interface BaseFieldProps {
  label: string;
  requiredLabel?: string;
  error?: string;
  hint?: string;
  id: string;
}

type InputFieldProps = BaseFieldProps & InputHTMLAttributes<HTMLInputElement>;
type TextareaFieldProps = BaseFieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>;
type SelectFieldProps = BaseFieldProps & SelectHTMLAttributes<HTMLSelectElement>;

function FieldWrapper({
  id,
  label,
  requiredLabel,
  error,
  hint,
  children,
}: BaseFieldProps & { children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-semibold text-slate-700">
          {label}
        </label>
        {requiredLabel && (
          <span className="text-[11px] font-medium text-slate-400">{requiredLabel}</span>
        )}
      </div>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const BASE_CONTROL_CLASSES =
  'w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2';

function controlStateClasses(hasError: boolean) {
  return hasError
    ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
    : 'border-slate-300 focus:border-medical-500 focus:ring-medical-100';
}

export function InputField({
  id,
  label,
  requiredLabel,
  error,
  hint,
  className = '',
  ...props
}: InputFieldProps) {
  return (
    <FieldWrapper id={id} label={label} requiredLabel={requiredLabel} error={error} hint={hint}>
      <input
        id={id}
        className={`${BASE_CONTROL_CLASSES} ${controlStateClasses(Boolean(error))} ${className}`}
        {...props}
      />
    </FieldWrapper>
  );
}

export function TextareaField({
  id,
  label,
  requiredLabel,
  error,
  hint,
  className = '',
  rows = 3,
  ...props
}: TextareaFieldProps) {
  return (
    <FieldWrapper id={id} label={label} requiredLabel={requiredLabel} error={error} hint={hint}>
      <textarea
        id={id}
        rows={rows}
        className={`${BASE_CONTROL_CLASSES} ${controlStateClasses(Boolean(error))} resize-y ${className}`}
        {...props}
      />
    </FieldWrapper>
  );
}

export function SelectField({
  id,
  label,
  requiredLabel,
  error,
  hint,
  className = '',
  children,
  ...props
}: SelectFieldProps) {
  return (
    <FieldWrapper id={id} label={label} requiredLabel={requiredLabel} error={error} hint={hint}>
      <select
        id={id}
        className={`${BASE_CONTROL_CLASSES} ${controlStateClasses(Boolean(error))} ${className}`}
        {...props}
      >
        {children}
      </select>
    </FieldWrapper>
  );
}
