import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'medcall-btn-primary text-white border border-transparent focus-visible:ring-[#2DBBC7]',
  secondary:
    'bg-[#E8F6FC] text-[#075B87] hover:bg-[#d5effa] hover:border-[#2DBBC7]/50 focus-visible:ring-[#217FB3] border border-[#217FB3]/20 shadow-2xs active:scale-[0.985]',
  outline:
    'bg-white/90 text-[#172B3A] hover:bg-[#E8F6FC]/55 hover:border-[#217FB3]/45 hover:text-[#075B87] focus-visible:ring-[#217FB3] border border-slate-200/90 shadow-2xs active:scale-[0.985]',
  danger:
    'bg-gradient-to-r from-red-600 to-rose-600 text-white hover:from-red-700 hover:to-rose-700 focus-visible:ring-red-500 border border-transparent shadow-sm active:scale-[0.985]',
  ghost:
    'bg-transparent text-slate-600 hover:bg-[#E8F6FC]/70 hover:text-[#075B87] focus-visible:ring-[#217FB3] border border-transparent active:scale-[0.985]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-xl gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11 px-5 text-sm rounded-xl gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  icon,
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {loading ? (
        <Spinner
          size="sm"
          className={variant === 'primary' || variant === 'danger' ? '!text-white' : ''}
        />
      ) : (
        icon
      )}
      {children}
    </button>
  );
}
