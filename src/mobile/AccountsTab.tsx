import { AnimatePresence, motion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { normalizePlatform, type AccountPlatform, type AppLanguage } from '../types/account';
import { AccountRowCard } from './AccountRowCard';
import { LiquidSegmentedControl } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import type { MobileAccount, MobileViewState } from './mobileTypes';

type FilterMode = 'all' | 'open' | 'protected' | 'closed';

interface AccountsTabProps {
  language: AppLanguage;
  accounts: MobileAccount[];
  platformTab: AccountPlatform;
  onPlatformChange: (platform: AccountPlatform) => void;
  viewStates: Record<string, MobileViewState>;
  onRunAccount: (id: string) => void;
  onTogglePower: (id: string, nextOpen: boolean) => void;
  onOpenSettings: (account: MobileAccount) => void;
}

export function AccountsTab({
  language,
  accounts,
  platformTab,
  onPlatformChange,
  viewStates,
  onRunAccount,
  onTogglePower,
  onOpenSettings,
}: AccountsTabProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const t = getMobileStrings(language);
  const dir = getMobileDir(language);

  const museCount = useMemo(
    () => accounts.filter((a) => normalizePlatform(a.platform) === 'muse').length,
    [accounts],
  );
  const tiktokCount = useMemo(
    () => accounts.filter((a) => normalizePlatform(a.platform) === 'tiktok').length,
    [accounts],
  );
  const platformAccounts = useMemo(
    () => accounts.filter((a) => normalizePlatform(a.platform) === platformTab),
    [accounts, platformTab],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return platformAccounts.filter((acc) => {
      const isOpen = Boolean(viewStates[acc.id]?.isOpen);
      if (filter === 'open' && !isOpen) return false;
      if (filter === 'protected' && !acc.tunnel.enabled) return false;
      if (filter === 'closed' && isOpen) return false;
      if (q && !acc.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [platformAccounts, viewStates, filter, query]);

  return (
    <div dir={dir} className="flex flex-col gap-4 px-4 pt-3 pb-28">
      <header className="flex items-baseline justify-between gap-2">
        <h1 className="text-[22px] font-bold tracking-[-0.025em] text-white">
          {t.navAccounts}
        </h1>
        <span dir="ltr" className="text-[12px] font-semibold text-white/45 tabular-nums">
          {platformAccounts.filter((a) => viewStates[a.id]?.isOpen).length} / {platformAccounts.length}
        </span>
      </header>

      <LiquidSegmentedControl<AccountPlatform>
        layoutId="accounts-platform-pill"
        value={platformTab}
        onChange={onPlatformChange}
        options={[
          { value: 'muse', label: `${t.platformMuse} (${museCount})` },
          { value: 'tiktok', label: `${t.platformTikTok} (${tiktokCount})` },
        ]}
      />

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-white/40" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          className="h-11 w-full rounded-full border border-white/10 bg-[#10151E] ps-10 pe-10 text-[13.5px] text-white placeholder:text-white/36 transition-colors focus:border-sky-400/50 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t.cancel}
            className="absolute top-1/2 end-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/45 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <LiquidSegmentedControl<FilterMode>
        layoutId="accounts-filter-pill"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: t.filterAll },
          { value: 'open', label: t.filterOpen },
          { value: 'protected', label: t.filterProtected },
          { value: 'closed', label: t.filterClosed },
        ]}
      />

      {platformAccounts.length === 0 ? (
        <div className="mt-4 rounded-[24px] border border-dashed border-white/14 bg-white/[0.025] px-5 py-10 text-center">
          <p className="text-[14.5px] font-semibold text-white">{t.emptyTitle}</p>
          <p className="mt-1.5 text-[12.5px] text-white/50">{t.emptyBody}</p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-[13px] text-white/45">{t.noResults}</p>
      ) : (
        <motion.div layout className="flex flex-col gap-2">
          <AnimatePresence mode="popLayout">
            {filtered.map((acc) => (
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
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
