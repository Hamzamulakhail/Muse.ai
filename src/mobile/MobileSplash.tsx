import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { getMobileStrings } from './mobileStrings';
import type { AppLanguage } from '../types/account';
import { MobileBrandLogo } from './MobilePrimitives';

/**
 * Flagship app-launch splash animation: circular RM Automation emblem reveals inside
 * a luminous orbital halo sweep, then smoothly lifts away into the dashboard.
 */
export function MobileSplash({
  language,
  onDone,
}: {
  language: AppLanguage;
  onDone: () => void;
}) {
  const t = getMobileStrings(language);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onDone();
    }, 1850);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04, filter: 'blur(8px)' }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#06080C]"
    >
      {/* Ambient radial lighting */}
      <motion.div
        aria-hidden="true"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1.15, opacity: 1 }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute h-[320px] w-[320px] rounded-full bg-[radial-gradient(circle,rgba(14,165,233,0.28)_0%,rgba(16,185,129,0.10)_45%,transparent_72%)] blur-2xl"
      />

      {/* Orbital spinning ring + emblem */}
      <div className="relative flex h-[136px] w-[136px] items-center justify-center">
        <motion.svg
          viewBox="0 0 136 136"
          className="absolute inset-0 h-full w-full"
          initial={{ rotate: -90, opacity: 0 }}
          animate={{ rotate: 270, opacity: 1 }}
          transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <defs>
            <linearGradient id="splashRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#A3E635" />
            </linearGradient>
          </defs>
          <circle
            cx="68"
            cy="68"
            r="60"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="2.5"
          />
          <motion.circle
            cx="68"
            cy="68"
            r="60"
            fill="none"
            stroke="url(#splashRingGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 0.92 }}
            transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
            style={{ filter: 'drop-shadow(0 0 8px rgba(56,189,248,0.55))' }}
          />
        </motion.svg>

        <motion.div
          initial={{ scale: 0.55, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.12 }}
        >
          <MobileBrandLogo size={92} glow />
        </motion.div>
      </div>

      {/* Title reveal */}
      <motion.h1
        initial={{ y: 14, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.55, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="mt-7 text-[20px] font-bold tracking-[-0.02em] text-white"
      >
        {t.appName}
      </motion.h1>

      <motion.p
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="mt-1.5 text-[12.5px] font-medium text-white/50"
      >
        {t.subtitle}
      </motion.p>

      {/* Sleek loading bar sheen */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.55 }}
        className="mt-9 h-[3px] w-32 overflow-hidden rounded-full bg-white/10"
      >
        <motion.div
          initial={{ x: '-100%' }}
          animate={{ x: '0%' }}
          transition={{ duration: 1.15, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="h-full w-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-lime-300"
        />
      </motion.div>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7 }}
        dir="ltr"
        className="absolute bottom-8 text-[11px] font-medium tracking-[0.03em] text-white/35"
      >
        {t.poweredBy}
      </motion.p>
    </motion.div>
  );
}
