/*
From Uiverse.io by dexter-st - https://uiverse.io/dexter-st/chatty-tiger-23
MIT License, Copyright (c) dexter-st
Adapted for MEDCALL's global visual design system.
*/

import { useId, type ReactNode } from 'react';

interface BrandPatternProps {
  tone?: 'cyan' | 'white' | 'subtle';
  className?: string;
}

/**
 * Tileable geometric vector reproduction of MEDCALL's official "MC + ECG Heartbeat" pattern.
 */
export function MedcallBrandPattern({
  tone = 'subtle',
  className = '',
}: BrandPatternProps) {
  const patternId = useId().replace(/:/g, '');
  const strokeColor =
    tone === 'white'
      ? 'rgba(255, 255, 255, 0.14)'
      : tone === 'cyan'
        ? 'rgba(45, 187, 199, 0.22)'
        : 'rgba(33, 127, 179, 0.08)';

  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      width="100%"
      height="100%"
    >
      <defs>
        <pattern
          id={`mc-pattern-${patternId}`}
          width="116"
          height="72"
          patternUnits="userSpaceOnUse"
        >
          {/* Left M -> C motif */}
          <path
            d="M8 46 V20 L19 34 L30 20 V46"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M52 24 A13 13 0 1 0 52 42"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Heartbeat ECG connector */}
          <path
            d="M47 33 H54 L57 26 L61 42 L65 21 L69 39 L72 33 H78"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Right mirrored C <- M accent */}
          <path
            d="M78 24 A13 13 0 1 1 78 42"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M90 46 V20 L99 33 L108 20 V46"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#mc-pattern-${patternId})`} />
    </svg>
  );
}

interface IsometricCubeProps {
  size?: number;
  variant?: 'default' | 'alt';
  className?: string;
}

function IsometricCube({
  size = 42,
  variant = 'default',
  className = '',
}: IsometricCubeProps) {
  return (
    <div
      className={`medcall-cube-scene pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <div
        className={`medcall-iso-cube ${variant === 'alt' ? 'medcall-iso-cube--alt' : ''}`}
        style={{ '--cube-size': `${size}px` } as React.CSSProperties}
      >
        <div className="medcall-iso-face medcall-iso-face--front" />
        <div className="medcall-iso-face medcall-iso-face--back" />
        <div className="medcall-iso-face medcall-iso-face--right" />
        <div className="medcall-iso-face medcall-iso-face--left" />
        <div className="medcall-iso-face medcall-iso-face--top" />
        <div className="medcall-iso-face medcall-iso-face--bottom" />
      </div>
    </div>
  );
}

/**
 * Selective 3D isometric cube accent cluster used in hero headers and featured empty states.
 */
export function IsometricCubesCluster({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative select-none ${compact ? 'h-20 w-24' : 'h-28 w-36'} ${className}`}
    >
      <div className="medcall-orbit-ring absolute inset-1 opacity-70" />
      <div className="medcall-orbit-ring medcall-orbit-ring--reverse absolute inset-4 opacity-50" />
      <IsometricCube
        size={compact ? 26 : 36}
        className="absolute start-4 top-5 drop-shadow-[0_12px_18px_rgba(45,187,199,0.35)]"
      />
      <IsometricCube
        size={compact ? 18 : 22}
        variant="alt"
        className="absolute end-3 bottom-3 opacity-85"
      />
    </div>
  );
}

const PARTICLE_PRESETS = [
  { top: '18%', insetInlineStart: '12%', size: 5, delay: '0s', duration: '6.4s' },
  { top: '34%', insetInlineStart: '78%', size: 6, delay: '1.1s', duration: '7.5s' },
  { top: '68%', insetInlineStart: '22%', size: 4, delay: '2.2s', duration: '6.8s' },
  { top: '24%', insetInlineStart: '48%', size: 4, delay: '0.6s', duration: '8.2s' },
  { top: '76%', insetInlineStart: '84%', size: 5, delay: '1.8s', duration: '7.1s' },
  { top: '52%', insetInlineStart: '62%', size: 3, delay: '2.9s', duration: '6.2s' },
];

export function AmbientParticles({
  count = 6,
  className = '',
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {PARTICLE_PRESETS.slice(0, count).map((p, idx) => (
        <span
          key={idx}
          className="medcall-particle"
          style={{
            top: p.top,
            insetInlineStart: p.insetInlineStart,
            width: `${p.size}px`,
            height: `${p.size}px`,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
        />
      ))}
    </div>
  );
}

interface MedcallHeroBannerProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  showCubes?: boolean;
}

/**
 * Unified MEDCALL glass + deep medical blue/cyan hero surface across modules.
 */
export function MedcallHeroBanner({
  eyebrow,
  title,
  subtitle,
  badge,
  actions,
  children,
  showCubes = true,
}: MedcallHeroBannerProps) {
  return (
    <section className="medcall-hero-surface rounded-2xl border border-[#2DBBC7]/25 p-5 text-white sm:p-6">
      <MedcallBrandPattern tone="white" className="absolute inset-0 opacity-65" />
      <AmbientParticles count={5} />

      <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          {(eyebrow || badge) && (
            <div className="flex flex-wrap items-center gap-2">
              {eyebrow && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wide text-[#E8F6FC] backdrop-blur-xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2DBBC7] shadow-[0_0_8px_#2DBBC7]" />
                  {eyebrow}
                </span>
              )}
              {badge}
            </div>
          )}

          <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            {title}
          </h2>

          {subtitle && (
            <p className="max-w-3xl text-xs leading-relaxed text-[#E8F6FC]/90 sm:text-sm">
              {subtitle}
            </p>
          )}

          {children && <div className="pt-2">{children}</div>}
        </div>

        <div className="flex shrink-0 items-center gap-4">
          {showCubes && <IsometricCubesCluster compact className="hidden md:block" />}
          {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
        </div>
      </div>
    </section>
  );
}
