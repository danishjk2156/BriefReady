'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'marketingPrimary'
  | 'appPrimary'
  | 'primary'
  | 'secondary'
  | 'icon'
  | 'ghost'
  | 'danger';

export type ButtonSize = 'sm' | 'md' | 'lg';
export type ButtonSurface = 'light' | 'dark';

export interface SharedButtonVisualProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  surface?: ButtonSurface;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  className?: string;
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    SharedButtonVisualProps {}

export interface ButtonLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>,
    SharedButtonVisualProps {
  href: string;
}

export function getButtonClasses({
  variant = 'appPrimary',
  size = 'md',
  surface = 'light',
  className = '',
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  surface?: ButtonSurface;
  className?: string;
}): string {
  const base =
    'group inline-flex shrink-0 items-center justify-center whitespace-nowrap font-sans font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F05A36]';

  if (variant === 'marketingPrimary') {
    const pillSize =
      size === 'sm'
        ? 'h-[46px] pl-5 pr-1.5 text-[14px] gap-3'
        : size === 'lg'
        ? 'h-[54px] pl-7 pr-2 text-[15.5px] gap-3.5'
        : 'h-[52px] pl-6 pr-2 text-[15px] gap-3.5';
    return `${base} rounded-full bg-[#F4EFE8] text-[#171311] shadow-[0_8px_24px_rgba(0,0,0,0.22)] hover:-translate-y-[1px] hover:bg-[#FBF8F3] hover:shadow-[0_12px_28px_rgba(0,0,0,0.3)] active:translate-y-0 ${pillSize} ${className}`;
  }

  if (variant === 'icon') {
    const iconSize = size === 'sm' ? 'h-10 w-10' : 'h-11 w-11';
    const iconSurface =
      surface === 'dark'
        ? 'border border-[#3D2E27] bg-[#271C18]/90 text-[#F4EFE8] hover:border-[#E5A18D]/60 hover:bg-[#32241F]'
        : 'border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]';
    return `${base} rounded-full ${iconSize} ${iconSurface} ${className}`;
  }

  const sizeClass =
    size === 'sm'
      ? 'h-9 px-3.5 text-[13px] gap-1.5'
      : size === 'lg'
      ? 'h-12 px-6 text-[15px] gap-2'
      : 'h-11 px-5 text-[14.5px] gap-2';

  if (variant === 'appPrimary' || variant === 'primary') {
    return `${base} rounded-[10px] border border-transparent bg-[var(--brand)] text-[var(--on-brand)] shadow-[0_2px_10px_rgba(184,66,43,0.18)] hover:bg-[var(--brand-hover)] ${sizeClass} ${className}`;
  }

  if (variant === 'secondary') {
    const secSurface =
      surface === 'dark'
        ? 'border border-[#F4EFE8]/24 bg-transparent font-medium text-[#F4EFE8] hover:border-[#E5A18D]/65 hover:bg-white/[0.05]'
        : 'border border-[var(--border-strong)] bg-transparent font-medium text-[var(--text-primary)] hover:border-[var(--text-muted)] hover:bg-[var(--bg-subtle)]';
    return `${base} rounded-[10px] ${secSurface} ${sizeClass} ${className}`;
  }

  if (variant === 'danger') {
    return `${base} rounded-[10px] border border-transparent bg-[#9E2E24] text-[#FBF8F3] shadow-sm hover:bg-[#702A26] ${sizeClass} ${className}`;
  }

  // ghost
  const ghostSurface =
    surface === 'dark'
      ? 'border border-transparent bg-transparent font-medium text-[#BFB0A6] hover:bg-white/[0.06] hover:text-[#F4EFE8]'
      : 'border border-transparent bg-transparent font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]';
  return `${base} rounded-[10px] ${ghostSurface} ${sizeClass} ${className}`;
}

function MarketingArrowCircle({ size = 'md' }: { size?: ButtonSize }) {
  const circleDim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-[38px] w-[38px]' : 'h-9 w-9';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex ${circleDim} shrink-0 items-center justify-center rounded-full bg-[#B8422B] text-[#F4EFE8] transition-all duration-200 group-hover:translate-x-0.5 group-hover:bg-[#F05A36]`}
    >
      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-[1px]" />
    </span>
  );
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'appPrimary',
    size = 'md',
    surface = 'light',
    isLoading = false,
    leftIcon,
    rightIcon,
    className = '',
    disabled,
    children,
    type = 'button',
    ...props
  },
  ref
) {
  const classes = getButtonClasses({ variant, size, surface, className });

  return (
    <button ref={ref} type={type} disabled={disabled || isLoading} className={classes} {...props}>
      {isLoading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : leftIcon ? (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {leftIcon}
        </span>
      ) : null}
      {variant === 'icon' ? children : <span>{children}</span>}
      {variant === 'marketingPrimary' ? (
        <MarketingArrowCircle size={size} />
      ) : rightIcon ? (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {rightIcon}
        </span>
      ) : null}
    </button>
  );
});

export function ButtonLink({
  href,
  variant = 'appPrimary',
  size = 'md',
  surface = 'light',
  leftIcon,
  rightIcon,
  className = '',
  children,
  ...props
}: ButtonLinkProps) {
  const classes = getButtonClasses({ variant, size, surface, className });
  const content = (
    <>
      {leftIcon ? (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {leftIcon}
        </span>
      ) : null}
      {variant === 'icon' ? children : <span>{children}</span>}
      {variant === 'marketingPrimary' ? (
        <MarketingArrowCircle size={size} />
      ) : rightIcon ? (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {rightIcon}
        </span>
      ) : null}
    </>
  );

  if (href.startsWith('#') || href.startsWith('http')) {
    return (
      <a href={href} className={classes} {...props}>
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={classes} {...props}>
      {content}
    </Link>
  );
}
