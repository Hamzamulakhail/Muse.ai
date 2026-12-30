import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Play,
  Power,
  RotateCw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { getPartitionName, getPlatformHomeUrl, type AppLanguage } from '../types/account';
import { MobileBrandLogo } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import {
  getTunnelBadgeLabel,
  getTunnelSummary,
  type MobileAccount,
  type MobileViewState,
} from './mobileTypes';

interface WorkspaceOverlayProps {
  language: AppLanguage;
  account: MobileAccount | null;
  viewState?: MobileViewState;
  onCloseOverlay: () => void;
  onRunAccount: (id: string) => void;
  onCloseAccount: (id: string) => void;
  onEditAccount: (account: MobileAccount) => void;
  onDisableTunnel: (id: string) => void;
}

export function WorkspaceOverlay({
  language,
  account,
  viewState,
  onCloseOverlay,
  onRunAccount,
  onCloseAccount,
  onEditAccount,
  onDisableTunnel,
}: WorkspaceOverlayProps) {
  const t = getMobileStrings(language);
  const dir = getMobileDir(language);
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const isOpen = Boolean(viewState?.isOpen);
  const isConnecting = viewState?.status === 'connecting';
  const isError = Boolean(account?.tunnel.enabled && viewState?.status === 'error');
  const proto = account ? getTunnelBadgeLabel(account.tunnel) : 'WG';
  const endpointSummary = account ? getTunnelSummary(account.tunnel) : '';

  return (
    <AnimatePresence>
      {account && (
        <motion.div
          dir={dir}
          initial={{ x: dir === 'rtl' ? '-100%' : '100%', opacity: 0.92 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: dir === 'rtl' ? '-100%' : '100%', opacity: 0.92 }}
          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          className="absolute inset-0 z-50 flex flex-col bg-[#06090D]"
        >
          <header className="flex h-[56px] shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#0D121A]/95 px-3 backdrop-blur-xl">
            <button
              type="button"
              onClick={onCloseOverlay}
              aria-label={t.back}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white/80 hover:bg-white/[0.12]"
            >
              <BackIcon className="h-[18px] w-[18px]" />
            </button>

            <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
              <span
                style={{ backgroundColor: account.color }}
                className="h-2.5 w-2.5 shrink-0 rounded-full"
              />
              <span className="truncate text-[14px] font-semibold text-white">{account.name}</span>
              {account.tunnel.enabled && isOpen && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  <span>{proto}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onEditAccount(account)}
              aria-label={t.settings}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white/75 hover:bg-white/[0.12]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </header>

          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-8 text-center">
            {isConnecting ? (
              <div className="flex w-full max-w-[320px] flex-col items-center rounded-[28px] border border-amber-400/25 bg-[#121721] p-7">
                <Loader2 className="h-10 w-10 animate-spin text-amber-400" />
                <h2 className="mt-4 text-[17px] font-bold text-white">
                  {t.workspaceConnectingTitle}
                </h2>
                <p className="mt-1.5 text-[12.5px] text-white/55">{t.workspaceConnectingBody}</p>
                {endpointSummary && (
                  <p
                    dir="ltr"
                    className="mt-4 rounded-xl bg-black/30 px-3 py-1.5 font-mono text-[11.5px] text-amber-200/85"
                  >
                    {proto} · {endpointSummary}
                  </p>
                )}
              </div>
            ) : isError ? (
              <div className="flex w-full max-w-[340px] flex-col items-center rounded-[28px] border border-rose-400/35 bg-[#181216] p-7">
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-300">
                  <ShieldAlert className="h-7 w-7" />
                </span>
                <h2 className="mt-4 text-[17px] font-bold text-white">{t.workspaceErrorTitle}</h2>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/65">
                  {t.killSwitchError(viewState?.errorCode ?? null)}
                </p>

                <div className="mt-5 flex w-full flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => onRunAccount(account.id)}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#BEF264] to-[#84CC16] text-[13px] font-bold text-[#071104]"
                  >
                    <RotateCw className="h-4 w-4" />
                    <span>{t.retry}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditAccount(account)}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.06] text-[13px] font-medium text-white"
                  >
                    <Settings className="h-4 w-4" />
                    <span>{t.settings}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDisableTunnel(account.id)}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 text-[12px] font-medium text-white/55 hover:text-rose-300"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>{t.turnOffTunnel}</span>
                  </button>
                </div>
              </div>
            ) : isOpen ? (
              <div className="flex w-full max-w-[340px] flex-col items-center rounded-[28px] border border-white/12 bg-[#111722] p-7">
                <MobileBrandLogo size={62} glow />
                <span className="mt-4 text-[11px] font-semibold tracking-[0.06em] uppercase text-[#38BDF8]">
                  {t.workspacePreviewBadge}
                </span>
                <h2 className="mt-2 text-[18px] font-bold text-white">{account.name}</h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-white/55">
                  {t.workspacePreviewNote}
                </p>

                <dl className="mt-5 flex w-full flex-col gap-2 border-y border-white/[0.08] py-3.5 text-[11.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-white/45">{t.labelUrl}</dt>
                    <dd dir="ltr" className="font-mono text-white/85">
                      {getPlatformHomeUrl(account.platform)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-white/45">{t.labelProfile}</dt>
                    <dd dir="ltr" className="max-w-[170px] truncate font-mono text-white/85">
                      {getPartitionName(account.id)}
                    </dd>
                  </div>
                  {account.tunnel.enabled && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-emerald-300">{proto}</dt>
                      <dd dir="ltr" className="max-w-[170px] truncate font-mono text-emerald-200">
                        {endpointSummary || t.verifiedLabel}
                      </dd>
                    </div>
                  )}
                </dl>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => onCloseAccount(account.id)}
                  className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-rose-400/35 bg-rose-500/15 text-[13px] font-semibold text-rose-200"
                >
                  <Power className="h-4 w-4" />
                  <span>{t.close}</span>
                </motion.button>
              </div>
            ) : (
              <div className="flex w-full max-w-[340px] flex-col items-center rounded-[28px] border border-white/10 bg-[#10151E] p-7">
                <MobileBrandLogo size={58} />
                <h2 className="mt-4 text-[18px] font-bold text-white">
                  {t.workspaceOfflineTitle}
                </h2>
                <p className="mt-1.5 text-[12.5px] text-white/55">{t.workspaceOfflineBody}</p>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => onRunAccount(account.id)}
                  className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#BEF264] to-[#84CC16] text-[14px] font-bold text-[#071104] shadow-[0_10px_24px_rgba(163,230,53,0.25)]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{t.run}</span>
                </motion.button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
