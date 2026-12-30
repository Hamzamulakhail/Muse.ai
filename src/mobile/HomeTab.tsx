import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { normalizePlatform, type AccountPlatform, type AppLanguage } from '../types/account';
import { AccountRowCard } from './AccountRowCard';
import { LiquidSegmentedControl, MobileBrandLogo, RadialStatusRing } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import type { MobileAccount, MobileViewState } from './mobileTypes';

interface HomeTabProps {
  language: AppLanguage;
  accounts: MobileAccount[];
  platformTab: AccountPlatform;
  onPlatformChange: (platform: AccountPlatform) => void;
  viewStates: Record<string, MobileViewState>;
  onRunAccount: (id: string) => void;
  onTogglePower: (id: string, nextOpen: boolean) => void;
  onOpenSettings: (account: MobileAccount) => void;
  onAddAccount: () => void;
  onViewAllAccounts: () => void;
}

/**
 * Sleek zero-duplication OLED Dashboard:
 * - Clean minimal top bar (logo + name + live status indicator)
 * - Compact horizontal hero card with glowing radial ring + live stacked numbers
 * - Separate Muse & TikTok platform tabs right above the fold with direct 1-tap Run ▶
 */
export function HomeTab({
  language,
  accounts,
  platformTab,
  onPlatformChange,
  viewStates,
  onRunAccount,
  onTogglePower,
  onOpenSettings,
  onAddAccount,
  onViewAllAccounts,
}: HomeTabProps) {
  const t = getMobileStrings(language);
  const dir = getMobileDir(language);
  const Chevron = dir === 'rtl' ? ChevronLeft : ChevronRight;

  const openCount = accounts.filter((a) => viewStates[a.id]?.isOpen).length;
  const protectedOpenCount = accounts.filter(
    (a) => viewStates[a.id]?.isOpen && a.tunnel.enabled,
  ).length;
  const armedClosedCount = accounts.filter(
    (a) => !viewStates[a.id]?.isOpen && a.tunnel.enabled,
  ).length;
  const totalProtected = accounts.filter((a) => a.tunnel.enabled).length;
  const offlineCount = Math.max(0, accounts.length - openCount);
  const closedPlainCount = Math.max(0, offlineCount - armedClosedCount);

  const museCount = accounts.filter((a) => normalizePlatform(a.platform) === 'muse').length;
  const tiktokCount = accounts.filter((a) => normalizePlatform(a.platform) === 'tiktok').length;
  const platformAccounts = accounts.filter((a) => normalizePlatform(a.platform) === platformTab);

  return (
    <motion.div
      dir={dir}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-4 px-4 pt-3 pb-28"
    >
      {/* Minimal sleek header — zero duplicate icon buttons */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <MobileBrandLogo size={36} glow />
          <div className="min-w-0">
            <h1 className="truncate text-[15.5px] font-bold tracking-[-0.02em] text-white">
              {t.appName}
            </h1>
            <p className="truncate text-[11px] text-white/45">{t.subtitle}</p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[10.5px] font-semibold text-white/75 backdrop-blur-xl">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              openCount > 0 ? 'bg-emerald-400 shadow-[0_0_8px_#34D399]' : 'bg-slate-500'
            }`}
          />
          <span>
            {openCount > 0 ? t.liveStatusOnline(openCount) : t.liveStatusIdle}
          </span>
        </span>
      </header>

      {/* Modern compact horizontal Hero Bento Card */}
      <section className="relative overflow-hidden rounded-[28px] border border-white/12 bg-gradient-to-br from-[#161D28] via-[#10151E] to-[#0A0E14] p-4 shadow-[0_20px_48px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.10)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 right-0 h-36 w-36 rounded-full bg-sky-500/14 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 left-0 h-32 w-32 rounded-full bg-lime-400/10 blur-3xl"
        />

        <div className="relative flex items-center gap-4">
          <RadialStatusRing
            size={122}
            stroke={11}
            openCount={openCount}
            protectedOpenCount={protectedOpenCount}
            armedClosedCount={armedClosedCount}
            closedCount={closedPlainCount}
            totalCount={accounts.length}
            centerLabel={t.ringCenterLabel}
          />

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-white/[0.035] px-3 py-2">
              <span className="flex items-center gap-2 text-[11.5px] text-white/65">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]" />
                <span>{t.statOpen}</span>
              </span>
              <span dir="ltr" className="text-[14px] font-bold text-white tabular-nums">
                {openCount}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-white/[0.035] px-3 py-2">
              <span className="flex items-center gap-2 text-[11.5px] text-white/65">
                <span className="h-2 w-2 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
                <span>{t.statProtected}</span>
              </span>
              <span dir="ltr" className="text-[14px] font-bold text-white tabular-nums">
                {totalProtected}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-white/[0.035] px-3 py-2">
              <span className="flex items-center gap-2 text-[11.5px] text-white/65">
                <span className="h-2 w-2 rounded-full bg-slate-500" />
                <span>{t.statOffline}</span>
              </span>
              <span dir="ltr" className="text-[14px] font-bold text-white tabular-nums">
                {offlineCount}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Separate platform tabs (Muse | TikTok) */}
      <LiquidSegmentedControl<AccountPlatform>
        layoutId="home-platform-pill"
        value={platformTab}
        onChange={onPlatformChange}
        options={[
          { value: 'muse', label: `${t.platformMuse} (${museCount})` },
          { value: 'tiktok', label: `${t.platformTikTok} (${tiktokCount})` },
        ]}
      />

      {/* Accounts right above the fold with direct 1-tap Run ▶ */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[13.5px] font-semibold text-white/90">
            {platformTab === 'tiktok' ? t.platformTikTok : t.platformMuse}
          </h2>
          {platformAccounts.length > 0 && (
            <button
              type="button"
              onClick={onViewAllAccounts}
              className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[#38BDF8]"
            >
              <span>{t.viewAll}</span>
              <Chevron className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {platformAccounts.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-white/15 bg-white/[0.025] px-5 py-9 text-center">
            <p className="text-[15px] font-semibold text-white">{t.emptyTitle}</p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/50">{t.emptyBody}</p>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onAddAccount}
              className="mt-5 inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#BEF264] to-[#84CC16] px-5 text-[13px] font-bold text-[#071104] shadow-[0_8px_22px_rgba(163,230,53,0.25)]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span>{t.emptyCta}</span>
            </motion.button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {platformAccounts.slice(0, 6).map((acc) => (
              <AccountRowCard
                key={acc.id}
                language={language}
                account={acc}
                viewState={viewStates[acc.id]}
                onRun={() => onRunAccount(acc.id)}
                onTogglePower={(next) => onTogglePower(acc.id, next)}
                onOpenSettings={() => onOpenSettings(acc)}
              />
            ))}
          </div>
        )}
      </section>
    </motion.div>
  );
}
