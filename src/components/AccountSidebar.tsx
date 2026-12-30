import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Loader2,
  MoreVertical,
  PanelLeftClose,
  Pencil,
  Play,
  Plus,
  Power,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { getStrings, getTextDir } from '../lib/i18n';
import {
  normalizePlatform,
  type Account,
  type AccountPlatform,
  type AccountViewState,
  type AppLanguage,
  type UpdateState,
} from '../types/account';
import { BrandMark } from './BrandMark';

interface AccountSidebarProps {
  language: AppLanguage;
  width: number;
  accounts: Account[];
  platformTab: AccountPlatform;
  onPlatformChange: (platform: AccountPlatform) => void;
  activeAccountId: string | null;
  viewStates: Record<string, AccountViewState>;
  updateState: UpdateState;
  appVersion: string;
  onSelect: (id: string) => void;
  onOpenAccount: (id: string) => void;
  onCloseAccount: (id: string) => void;
  onOpenAll: () => void;
  onCloseAll: () => void;
  onToggleWg: (id: string, enabled: boolean) => void;
  onAdd: () => void;
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
  onCollapse: () => void;
  onLanguageChange: (language: AppLanguage) => void;
  onOpenUpdates: () => void;
}

function getInitials(name: string, language: AppLanguage): string {
  const trimmed = name.trim();
  if (!trimmed) return language === 'ps' ? 'م' : 'M';
  const words = trimmed.split(/\s+/);
  if (words.length >= 2) {
    const first = words[0].charAt(0);
    const second = words[1].charAt(0);
    return language === 'en' ? `${first}${second}`.toUpperCase() : `${first}${second}`;
  }
  const ch = trimmed.slice(0, 1);
  return language === 'en' ? ch.toUpperCase() : ch;
}

function getStatusInfo(
  language: AppLanguage,
  account: Account,
  viewState?: AccountViewState,
): {
  label: string;
  tone: 'open' | 'wg-open' | 'connecting' | 'error' | 'armed' | 'closed';
  dotClass: string;
} {
  const t = getStrings(language);
  const wgStatus = viewState?.wgStatus;

  if (wgStatus === 'connecting') {
    return {
      label: t.statusWgConnecting,
      tone: 'connecting',
      dotClass: 'bg-amber-400 animate-pulse',
    };
  }
  if (wgStatus === 'error' || (account.wgEnabled && viewState?.wgError)) {
    return {
      label: t.statusWgError,
      tone: 'error',
      dotClass: 'bg-danger',
    };
  }
  if (viewState?.isOpen) {
    if (viewState.error) {
      return {
        label: t.statusError,
        tone: 'error',
        dotClass: 'bg-danger',
      };
    }
    if (viewState.isLoading) {
      return {
        label: t.statusLoading,
        tone: account.wgEnabled ? 'wg-open' : 'open',
        dotClass: account.wgEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-[#38BDF8] animate-pulse',
      };
    }
    return account.wgEnabled
      ? {
          label: t.statusWgProtected,
          tone: 'wg-open',
          dotClass: 'bg-emerald-400',
        }
      : {
          label: t.statusOpen,
          tone: 'open',
          dotClass: 'bg-[#38BDF8]',
        };
  }
  if (account.wgEnabled) {
    return {
      label: t.statusWgArmed,
      tone: 'armed',
      dotClass: 'bg-emerald-500/60',
    };
  }
  return {
    label: t.statusClosed,
    tone: 'closed',
    dotClass: 'bg-slate-500/70',
  };
}

export function AccountSidebar({
  language,
  width,
  accounts,
  platformTab,
  onPlatformChange,
  activeAccountId,
  viewStates,
  updateState,
  appVersion,
  onSelect,
  onOpenAccount,
  onCloseAccount,
  onOpenAll,
  onCloseAll,
  onToggleWg,
  onAdd,
  onEdit,
  onDelete,
  onCollapse,
  onLanguageChange,
  onOpenUpdates,
}: AccountSidebarProps) {
  const [query, setQuery] = useState('');
  const [menuAccountId, setMenuAccountId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const t = getStrings(language);
  const dir = getTextDir(language);

  useEffect(() => {
    if (!menuAccountId) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        event.target instanceof Node &&
        !menuContainerRef.current.contains(event.target)
      ) {
        setMenuAccountId(null);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuAccountId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuAccountId]);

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

  const openCount = useMemo(
    () => platformAccounts.reduce((acc, item) => acc + (viewStates[item.id]?.isOpen ? 1 : 0), 0),
    [platformAccounts, viewStates],
  );

  const hasClosedAccounts = openCount < platformAccounts.length;
  const hasOpenAccounts = openCount > 0;
  const hasUpdateReady =
    updateState.status === 'available' || updateState.status === 'downloaded';

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return platformAccounts;
    return platformAccounts.filter((acc) => acc.name.toLowerCase().includes(q));
  }, [platformAccounts, query]);

  return (
    <aside
      dir={dir}
      aria-label={t.accountsHeading}
      style={{ width }}
      className="flex h-full shrink-0 flex-col border-r border-border-subtle bg-surface text-ink-primary select-none"
    >
      {/* Frameless top header — draggable region */}
      <div className="app-drag flex h-[48px] shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={26} />
          <h1 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-ink-primary">
            {t.appName}
          </h1>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          title={t.hideSidebar}
          aria-label={t.hideSidebar}
          className="app-no-drag inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary action stack */}
      <div className="flex shrink-0 flex-col gap-2 px-3 pt-3 pb-2.5">
        {/* Separate platform tabs (Muse | TikTok) */}
        <div
          role="tablist"
          aria-label={t.platformLabel}
          className="grid grid-cols-2 gap-1 rounded-lg border border-border-subtle bg-canvas/70 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={platformTab === 'muse'}
            onClick={() => onPlatformChange('muse')}
            className={`h-7 rounded-md px-1.5 text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
              platformTab === 'muse'
                ? 'bg-surface-raised font-semibold text-ink-primary shadow-[0_1px_2px_rgba(0,0,0,0.3)]'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            {t.platformMuse} ({museCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platformTab === 'tiktok'}
            onClick={() => onPlatformChange('tiktok')}
            className={`h-7 rounded-md px-1.5 text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
              platformTab === 'tiktok'
                ? 'bg-surface-raised font-semibold text-ink-primary shadow-[0_1px_2px_rgba(0,0,0,0.3)]'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            {t.platformTikTok} ({tiktokCount})
          </button>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-semibold whitespace-nowrap text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors duration-150 hover:bg-accent-hover active:bg-accent-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span className="truncate">{t.newAccount}</span>
        </button>

        {platformAccounts.length > 0 && (
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-border-subtle bg-canvas/70 p-1">
            <button
              type="button"
              onClick={onOpenAll}
              disabled={!hasClosedAccounts}
              className="inline-flex h-7 min-w-0 items-center justify-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:bg-surface-raised hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Play className="h-3 w-3 shrink-0" />
              <span className="truncate">{t.openAll}</span>
            </button>
            <button
              type="button"
              onClick={onCloseAll}
              disabled={!hasOpenAccounts}
              className="inline-flex h-7 min-w-0 items-center justify-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:bg-danger-bg/45 hover:text-danger disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-danger"
            >
              <Square className="h-3 w-3 shrink-0" />
              <span className="truncate">{t.closeAll}</span>
            </button>
          </div>
        )}

        {platformAccounts.length >= 2 && (
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="h-8 w-full rounded-lg border border-border-subtle bg-canvas/70 ps-8 pe-7 text-[12px] text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:border-accent focus:bg-canvas focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t.clearSearch}
                title={t.clearSearch}
                className="absolute top-1/2 end-1.5 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-ink-muted hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Section header */}
      {platformAccounts.length > 0 && (
        <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-0.5 pb-1.5 text-[11px] font-medium text-ink-muted">
          <span className="truncate">
            {platformTab === 'tiktok' ? t.platformTikTok : t.platformMuse}
          </span>
          <span className="shrink-0 tabular-nums text-ink-muted/90">
            {t.openCount(openCount, platformAccounts.length)}
          </span>
        </div>
      )}

      {/* Account list — strictly clean at every width from 220px to 460px */}
      <nav aria-label={t.accountsHeading} className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {platformAccounts.length === 0 ? (
          <div className="mx-1 mt-4 rounded-xl border border-dashed border-border-subtle bg-canvas/40 px-3 py-6 text-center">
            <p className="text-[12.5px] font-medium text-ink-secondary">{t.emptyAccountsTitle}</p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-muted">
              {t.emptyAccountsBody}
            </p>
          </div>
        ) : filteredAccounts.length === 0 ? (
          <p className="px-3 pt-6 text-center text-[12px] text-ink-muted">{t.noSearchResults}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {filteredAccounts.map((account) => {
              const isActive = account.id === activeAccountId;
              const viewState = viewStates[account.id];
              const isOpen = Boolean(viewState?.isOpen);
              const isConnecting = viewState?.wgStatus === 'connecting';
              const status = getStatusInfo(language, account, viewState);
              const isMenuOpen = menuAccountId === account.id;

              return (
                <li
                  key={account.id}
                  className={`group relative flex items-center gap-1 rounded-lg border px-1.5 py-1 transition-all duration-150 ${
                    isActive
                      ? 'border-border-strong bg-surface-raised text-ink-primary shadow-[0_1px_2px_rgba(0,0,0,0.28)]'
                      : 'border-transparent text-ink-secondary hover:bg-surface-hover/65 hover:text-ink-primary'
                  }`}
                >
                  {/* Active indicator bar */}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: account.color }}
                      className="absolute inset-y-2 start-0 w-[3px] rounded-full"
                    />
                  )}

                  {/* Main clickable account row */}
                  <button
                    type="button"
                    onClick={() => onSelect(account.id)}
                    aria-current={isActive ? 'true' : undefined}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-1 ps-1.5 pe-0.5 text-start focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                  >
                    <span className="relative shrink-0">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: account.color }}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-[12px] font-semibold text-white transition-opacity ${
                          isOpen ? 'opacity-100' : 'opacity-70'
                        }`}
                      >
                        {getInitials(account.name, language)}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`absolute -end-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ${
                          isActive ? 'ring-surface-raised' : 'ring-surface'
                        } ${status.dotClass}`}
                      />
                    </span>

                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span
                        className={`truncate text-[13px] leading-tight ${
                          isActive ? 'font-semibold text-ink-primary' : 'font-medium'
                        }`}
                      >
                        {account.name}
                      </span>
                      <span
                        className={`flex min-w-0 items-center gap-1 text-[11px] leading-tight ${
                          status.tone === 'error'
                            ? 'text-danger'
                            : status.tone === 'connecting'
                              ? 'text-amber-400'
                              : status.tone === 'wg-open'
                                ? 'text-emerald-400'
                                : status.tone === 'open'
                                  ? 'text-[#38BDF8]'
                                  : status.tone === 'armed'
                                    ? 'text-emerald-400/80'
                                    : 'text-ink-muted'
                        }`}
                      >
                        {account.wgEnabled &&
                          (status.tone === 'error' ? (
                            <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : status.tone === 'wg-open' ? (
                            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : (
                            <Shield className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ))}
                        <span className="truncate">{status.label}</span>
                      </span>
                    </span>
                  </button>

                  {/* Compact two-button action cluster — never crowds or overlaps text */}
                  <div
                    ref={isMenuOpen ? menuContainerRef : null}
                    className="relative flex shrink-0 items-center gap-0.5"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isOpen || isConnecting) {
                          onCloseAccount(account.id);
                        } else {
                          onOpenAccount(account.id);
                        }
                      }}
                      title={isOpen || isConnecting ? t.closeAccount : t.openAccount}
                      aria-label={`${isOpen || isConnecting ? t.closeAccount : t.openAccount}: ${account.name}`}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                        isConnecting
                          ? 'text-amber-400 hover:bg-danger-bg/45 hover:text-danger'
                          : isOpen
                            ? 'text-[#38BDF8] hover:bg-danger-bg/45 hover:text-danger'
                            : 'text-ink-muted hover:bg-surface-hover hover:text-[#38BDF8]'
                      }`}
                    >
                      {isConnecting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Power className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuAccountId((prev) => (prev === account.id ? null : account.id));
                      }}
                      title={t.moreActions}
                      aria-label={`${t.moreActions}: ${account.name}`}
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      className={`inline-flex h-7 w-6 items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                        isMenuOpen
                          ? 'bg-surface-hover text-ink-primary'
                          : 'text-ink-muted hover:bg-surface-hover hover:text-ink-primary'
                      }`}
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>

                    {/* Floating menu anchored strictly inward (end-0) so native WebContentsView never clips it */}
                    {isMenuOpen && (
                      <div
                        role="menu"
                        className="absolute top-8 end-0 z-40 w-[184px] overflow-hidden rounded-lg border border-border-strong bg-surface p-1 text-[12.5px] shadow-2xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuAccountId(null);
                            onEdit(account);
                          }}
                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-start text-ink-primary transition-colors hover:bg-surface-hover"
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                          <span className="truncate">{t.rename}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuAccountId(null);
                            onToggleWg(account.id, !account.wgEnabled);
                          }}
                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-start text-ink-primary transition-colors hover:bg-surface-hover"
                        >
                          <Shield
                            className={`h-3.5 w-3.5 shrink-0 ${
                              account.wgEnabled ? 'text-emerald-400' : 'text-ink-muted'
                            }`}
                          />
                          <span className="truncate">
                            {account.wgEnabled ? t.wgQuickOn : t.wgQuickOff}
                          </span>
                        </button>
                        <div className="my-1 h-px bg-border-subtle" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuAccountId(null);
                            onDelete(account);
                          }}
                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-start text-danger transition-colors hover:bg-danger-bg/45"
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{t.delete}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {/* International-standard compact utility footer */}
      <footer className="flex shrink-0 flex-col gap-2 border-t border-border-subtle bg-surface px-3 pt-2.5 pb-2.5">
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-canvas/70">
          {/* Update row */}
          <button
            type="button"
            onClick={onOpenUpdates}
            className={`flex h-9 w-full items-center justify-between gap-2 px-3 text-[12px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
              hasUpdateReady
                ? 'bg-accent/12 text-ink-primary hover:bg-accent/20'
                : 'text-ink-secondary hover:bg-surface-raised/80 hover:text-ink-primary'
            }`}
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <ArrowUpCircle
                className={`h-3.5 w-3.5 shrink-0 ${
                  hasUpdateReady ? 'text-accent' : 'text-ink-muted'
                }`}
              />
              <span className="truncate">{t.checkForUpdates}</span>
            </span>
            <span
              dir="ltr"
              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums ${
                hasUpdateReady
                  ? 'bg-accent/20 text-accent'
                  : 'bg-surface-raised text-ink-muted'
              }`}
            >
              v{appVersion}
            </span>
          </button>

          <div className="h-px bg-border-subtle" />

          {/* Balanced full-width language segmented toggle */}
          <div
            role="group"
            aria-label={t.languageLabel}
            className="grid grid-cols-2 gap-1 p-1"
          >
            <button
              type="button"
              onClick={() => onLanguageChange('ps')}
              aria-pressed={language === 'ps'}
              className={`h-7 rounded-lg text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                language === 'ps'
                  ? 'bg-surface-raised font-semibold text-ink-primary shadow-[0_1px_2px_rgba(0,0,0,0.3)]'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              پښتو
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              aria-pressed={language === 'en'}
              className={`h-7 rounded-lg text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                language === 'en'
                  ? 'bg-surface-raised font-semibold text-ink-primary shadow-[0_1px_2px_rgba(0,0,0,0.3)]'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* Clean credit signature */}
        <p
          dir="ltr"
          className="truncate pt-0.5 text-center text-[10.5px] font-medium tracking-[0.02em] text-ink-muted/85"
        >
          {t.poweredBy}
        </p>
      </footer>
    </aside>
  );
}
