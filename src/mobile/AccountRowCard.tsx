import { motion } from 'framer-motion';
import { Loader2, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AppLanguage } from '../types/account';
import { getMobileStrings } from './mobileStrings';
import { GlassSwitch } from './MobilePrimitives';
import {
  getTunnelBadgeLabel,
  type MobileAccount,
  type MobileViewState,
} from './mobileTypes';

function getInitials(name: string, language: AppLanguage): string {
  const trimmed = name.trim();
  if (!trimmed) return language === 'ps' ? 'م' : 'M';
  const words = trimmed.split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return trimmed.slice(0, 1).toUpperCase();
}

interface AccountRowCardProps {
  language: AppLanguage;
  account: MobileAccount;
  viewState?: MobileViewState;
  onRun: () => void;
  onTogglePower: (nextOpen: boolean) => void;
  onOpenSettings: () => void;
}

/**
 * Ultra-clean SINGLE-LINE account row:
 * [Avatar + dot]  [Name + compact status/protocol]  [Run ▶ button]  [ON/OFF switch]
 * Tapping Run immediately verifies the tunnel (if Kill Switch is ON) and launches directly.
 */
export function AccountRowCard({
  language,
  account,
  viewState,
  onRun,
  onTogglePower,
  onOpenSettings,
}: AccountRowCardProps) {
  const t = getMobileStrings(language);
  const isOpen = Boolean(viewState?.isOpen);
  const isConnecting = viewState?.status === 'connecting';
  const isError = viewState?.status === 'error';
  const tunnelEnabled = account.tunnel.enabled;
  const proto = getTunnelBadgeLabel(account.tunnel);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className={`group flex items-center gap-2.5 rounded-[22px] border px-3 py-2.5 transition-colors ${
        isError
          ? 'border-rose-400/30 bg-[#1A1216]'
          : isOpen
            ? 'border-sky-400/22 bg-gradient-to-r from-[#131C28] to-[#111722] shadow-[0_10px_28px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)]'
            : 'border-white/[0.08] bg-[#10151E] hover:bg-[#151C27]'
      }`}
    >
      {/* Tappable avatar & name opens Settings/details cleanly */}
      <button
        type="button"
        onClick={onOpenSettings}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-start focus-visible:outline-none"
      >
        <span
          style={{ backgroundColor: account.color }}
          className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] text-[13px] font-bold text-white shadow-md"
        >
          {getInitials(account.name, language)}
          <span
            aria-hidden="true"
            className={`absolute -end-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#10151E] ${
              isError
                ? 'bg-rose-400'
                : isConnecting
                  ? 'bg-amber-400 animate-pulse'
                  : isOpen
                    ? tunnelEnabled
                      ? 'bg-emerald-400'
                      : 'bg-[#38BDF8]'
                    : 'bg-slate-500'
            }`}
          />
        </span>

        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[13.5px] font-semibold leading-tight text-white">
            {account.name}
          </span>
          <span
            className={`flex min-w-0 items-center gap-1 text-[10.5px] font-medium leading-tight ${
              isError
                ? 'text-rose-300'
                : isConnecting
                  ? 'text-amber-300'
                  : isOpen
                    ? tunnelEnabled
                      ? 'text-emerald-300'
                      : 'text-[#38BDF8]'
                    : tunnelEnabled
                      ? 'text-emerald-300/75'
                      : 'text-white/42'
            }`}
          >
            {tunnelEnabled &&
              (isError ? (
                <ShieldAlert className="h-3 w-3 shrink-0" />
              ) : (
                <ShieldCheck className="h-3 w-3 shrink-0" />
              ))}
            <span className="truncate">
              {isError
                ? t.statusError
                : isConnecting
                  ? t.connecting
                  : isOpen
                    ? tunnelEnabled
                      ? `${proto} · ${t.statusOpen}`
                      : t.statusOpen
                    : tunnelEnabled
                      ? `${proto} · ${t.statusClosed}`
                      : t.statusClosed}
            </span>
          </span>
        </span>
      </button>

      {/* Single-line direct Run ▶ button */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        onClick={(e) => {
          e.stopPropagation();
          onRun();
        }}
        aria-label={`${isOpen ? t.view : t.run}: ${account.name}`}
        style={
          !isConnecting && !isOpen
            ? {
                backgroundColor: '#A3E635',
                backgroundImage: 'linear-gradient(135deg, #BEF264 0%, #84CC16 100%)',
              }
            : undefined
        }
        className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11.5px] font-bold tracking-[0.01em] whitespace-nowrap transition-all ${
          isConnecting
            ? 'border border-amber-400/35 bg-amber-500/15 text-amber-200'
            : isOpen
              ? 'border border-sky-400/35 bg-sky-500/18 text-sky-200 hover:bg-sky-500/28'
              : 'text-[#071104] shadow-[0_6px_16px_rgba(163,230,53,0.28)] hover:brightness-105'
        }`}
      >
        {isConnecting ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Play className="h-3 w-3 fill-current" />
        )}
        <span>{isConnecting ? t.connecting : isOpen ? t.view : t.run}</span>
      </motion.button>

      {/* Instant ON/OFF power switch */}
      <GlassSwitch
        checked={isOpen || isConnecting}
        onChange={onTogglePower}
        accent={tunnelEnabled ? 'emerald' : 'cyan'}
        ariaLabel={`${isOpen ? t.close : t.open}: ${account.name}`}
        size="sm"
      />
    </motion.div>
  );
}
