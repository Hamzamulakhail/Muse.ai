import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import logoUrl from '../assets/logo.png';

/**
 * Circular RM Automation emblem styled with a soft luminous glass edge.
 */
export function MobileBrandLogo({ size = 36, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${
        glow ? 'shadow-[0_0_28px_rgba(14,165,233,0.42)]' : ''
      }`}
      style={{ width: size, height: size }}
    >
      <img
        src={logoUrl}
        alt="RM Automation"
        width={size}
        height={size}
        draggable={false}
        className="h-full w-full rounded-full object-cover ring-1 ring-white/15"
      />
    </span>
  );
}

/**
 * Luminous liquid-glass toggle switch inspired by the user's Video 4 reference.
 * Features a glowing color bloom when active and a frosted spring-sliding glass thumb.
 */
export function GlassSwitch({
  checked,
  onChange,
  accent = 'emerald',
  disabled = false,
  ariaLabel,
  size = 'md',
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  accent?: 'emerald' | 'cyan' | 'violet';
  disabled?: boolean;
  ariaLabel: string;
  size?: 'sm' | 'md';
}) {
  const isSm = size === 'sm';
  const trackClass = isSm ? 'h-7 w-[50px]' : 'h-8 w-[60px]';
  const thumbClass = isSm ? 'h-5 w-5' : 'h-6 w-6';
  const travelX = isSm ? 22 : 28;

  const activeGradient =
    accent === 'emerald'
      ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_20px_rgba(16,185,129,0.52)]'
      : accent === 'violet'
        ? 'bg-gradient-to-r from-violet-600 to-fuchsia-500 shadow-[0_0_20px_rgba(139,92,246,0.52)]'
        : 'bg-gradient-to-r from-sky-500 to-cyan-400 shadow-[0_0_20px_rgba(14,165,233,0.52)]';

  return (
    <button
      type="button"
      dir="ltr"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex shrink-0 cursor-pointer items-center rounded-full border p-1 transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-45 ${trackClass} ${
        checked
          ? `border-white/30 ${activeGradient}`
          : 'border-white/12 bg-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]'
      }`}
    >
      <motion.span
        layout={false}
        animate={{
          x: checked ? travelX : 0,
          scale: checked ? 1.06 : 1,
        }}
        transition={{ type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }}
        className={`relative inline-flex items-center justify-center rounded-full border border-white/60 bg-gradient-to-br from-white/95 to-white/70 shadow-[0_2px_10px_rgba(0,0,0,0.35),inset_0_1px_1px_rgba(255,255,255,0.9)] backdrop-blur-md ${thumbClass}`}
      />
    </button>
  );
}

/**
 * Liquid glass segmented control inspired by the user's Video 2 reference.
 * Uses a shared layoutId pill that glides with elastic spring physics.
 */
export function LiquidSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className = '',
}: {
  options: Array<{ value: T; label: string; icon?: ReactNode }>;
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`relative flex items-center gap-0.5 rounded-full border border-white/12 bg-white/[0.05] p-1 backdrop-blur-xl ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`relative z-10 flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 py-2 text-[12px] font-semibold whitespace-nowrap transition-colors duration-200 ${
              active ? 'text-[#071018]' : 'text-white/65 hover:text-white/90'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 -z-10 rounded-full border border-white/70 bg-gradient-to-b from-white to-white/85 shadow-[0_6px_18px_rgba(255,255,255,0.18),inset_0_1px_1px_rgba(255,255,255,1)]"
              />
            )}
            {option.icon}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Multi-segment animated radial status ring inspired by the user's Image 2 reference.
 * Smoothly sweeps each segment proportional to live account counts.
 */
export function RadialStatusRing({
  openCount,
  protectedOpenCount,
  armedClosedCount,
  closedCount,
  totalCount,
  centerLabel,
  size = 128,
  stroke = 11,
}: {
  openCount: number;
  protectedOpenCount: number;
  armedClosedCount: number;
  closedCount: number;
  totalCount: number;
  centerLabel: string;
  size?: number;
  stroke?: number;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(totalCount, 1);

  const regularOpen = Math.max(0, openCount - protectedOpenCount);
  const segments = [
    { key: 'wg-open', count: protectedOpenCount, color: '#34D399' }, // emerald
    { key: 'open', count: regularOpen, color: '#38BDF8' }, // cyan
    { key: 'armed', count: armedClosedCount, color: '#A3E635' }, // electric lime
    { key: 'closed', count: closedCount, color: '#283244' }, // muted slate
  ].filter((seg) => seg.count > 0);

  const gap = segments.length > 1 ? 6 : 0;
  let offsetAcc = 0;

  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-full bg-gradient-to-tr from-sky-500/20 via-emerald-500/15 to-lime-400/12 blur-xl"
      />

      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth={stroke}
        />

        {totalCount > 0 &&
          segments.map((seg, idx) => {
            const rawLen = (seg.count / safeTotal) * circumference;
            const len = Math.max(5, rawLen - gap);
            const dashOffset = -offsetAcc;
            offsetAcc += rawLen;

            return (
              <motion.circle
                key={seg.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${len} ${circumference}`}
                strokeDashoffset={dashOffset}
                initial={{ pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  duration: 0.8,
                  delay: idx * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{
                  filter: seg.key === 'closed' ? undefined : `drop-shadow(0 0 6px ${seg.color}66)`,
                }}
              />
            );
          })}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <motion.span
          key={openCount}
          initial={{ y: 4, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.3 }}
          dir="ltr"
          className="text-[28px] font-bold leading-none tracking-[-0.03em] text-white tabular-nums"
        >
          {openCount}
        </motion.span>
        <span className="mt-1 text-[10px] font-medium text-white/48">{centerLabel}</span>
      </div>
    </div>
  );
}
