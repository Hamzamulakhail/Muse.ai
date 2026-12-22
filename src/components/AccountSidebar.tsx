import { useMemo, useState } from 'react';
import { Globe, PanelLeftClose, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { getStrings, getTextDir } from '../lib/i18n';
import type { Account, AccountViewState, AppLanguage } from '../types/account';
import { BrandMark } from './BrandMark';

interface AccountSidebarProps {
  language: AppLanguage;
  accounts: Account[];
  activeAccountId: string | null;
  viewStates: Record<string, AccountViewState>;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (account: Account) => void;
  onDelete: (account: Account) => void;
  onCollapse: () => void;
  onLanguageChange: (language: AppLanguage) => void;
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

function getAccountStateLabel(language: AppLanguage, viewState?: AccountViewState): string {
  const t = getStrings(language);
  if (!viewState) return t.statusIdle;
  if (viewState.error) return t.statusError;
  if (viewState.isLoading) return t.statusLoading;
  if (viewState.hasView) return t.statusOpen;
  return t.statusIdle;
}

export function AccountSidebar({
  language,
  accounts,
  activeAccountId,
  viewStates,
  onSelect,
  onAdd,
  onRename,
  onDelete,
  onCollapse,
  onLanguageChange,
}: AccountSidebarProps) {
  const [query, setQuery] = useState('');
  const t = getStrings(language);
  const dir = getTextDir(language);

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((acc) => acc.name.toLowerCase().includes(q));
  }, [accounts, query]);

  return (
    <aside
      dir={dir}
      aria-label={t.accountsHeading}
      className="flex h-full w-[272px] shrink-0 flex-col border-r border-border-subtle bg-surface text-ink-primary select-none"
    >
      {/* Top header */}
      <div className="flex h-[48px] shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={24} />
          <h1 className="truncate text-[15px] font-semibold leading-none text-ink-primary">
            {t.appName}
          </h1>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          title={t.hideSidebar}
          aria-label={t.hideSidebar}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Add account action + optional search */}
      <div className="flex shrink-0 flex-col gap-2.5 px-3.5 pt-3.5 pb-2.5">
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 text-[13px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-accent-hover active:bg-accent-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>{t.newAccount}</span>
        </button>

        {accounts.length >= 2 && (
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
              className="h-8 w-full rounded-md border border-border-subtle bg-canvas ps-8 pe-7 text-[12.5px] text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:border-accent focus:outline-none"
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

      {/* Section label */}
      {accounts.length > 0 && (
        <div className="flex shrink-0 items-center justify-between px-4 py-1.5 text-[11.5px] text-ink-muted">
          <span>{t.accountsHeading}</span>
          <span className="tabular-nums">{t.accountsCount(accounts.length)}</span>
        </div>
      )}

      {/* Account list */}
      <nav aria-label={t.accountsHeading} className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
        {accounts.length === 0 ? (
          <div className="px-2 pt-8 text-center">
            <p className="text-[13px] font-medium text-ink-secondary">{t.emptyAccountsTitle}</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">
              {t.emptyAccountsBody}
            </p>
          </div>
        ) : filteredAccounts.length === 0 ? (
          <p className="px-3 pt-6 text-center text-[12.5px] text-ink-muted">
            {t.noSearchResults}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {filteredAccounts.map((account) => {
              const isActive = account.id === activeAccountId;
              const viewState = viewStates[account.id];
              const stateLabel = getAccountStateLabel(language, viewState);

              return (
                <li
                  key={account.id}
                  className={`group flex items-center gap-1 rounded-lg border px-1.5 py-1 transition-colors duration-150 ${
                    isActive
                      ? 'border-border-strong bg-surface-raised text-ink-primary'
                      : 'border-transparent text-ink-secondary hover:bg-surface-hover/70 hover:text-ink-primary'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(account.id)}
                    aria-current={isActive ? 'true' : undefined}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-1.5 px-1 text-start focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: account.color }}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[12px] font-semibold text-white"
                    >
                      {getInitials(account.name, language)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={`truncate text-[13.5px] leading-snug ${
                          isActive ? 'font-semibold text-ink-primary' : 'font-medium'
                        }`}
                      >
                        {account.name}
                      </span>
                      <span
                        className={`truncate text-[11px] leading-tight ${
                          viewState?.error ? 'text-danger' : 'text-ink-muted'
                        }`}
                      >
                        {stateLabel}
                      </span>
                    </span>
                  </button>

                  <div
                    className={`flex shrink-0 items-center gap-0.5 transition-opacity duration-150 ${
                      isActive
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRename(account);
                      }}
                      title={t.rename}
                      aria-label={`${t.rename}: ${account.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(account);
                      }}
                      title={t.delete}
                      aria-label={`${t.delete}: ${account.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-muted transition-colors duration-150 hover:bg-danger-bg/50 hover:text-danger focus-visible:outline-2 focus-visible:outline-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {/* Language switcher + quiet privacy footer */}
      <footer className="flex shrink-0 flex-col gap-2.5 border-t border-border-subtle px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-muted">
            <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.languageLabel}</span>
          </span>
          <div
            role="group"
            aria-label={t.languageLabel}
            className="inline-flex items-center gap-0.5 rounded-md border border-border-subtle bg-canvas p-0.5"
          >
            <button
              type="button"
              onClick={() => onLanguageChange('ps')}
              aria-pressed={language === 'ps'}
              className={`rounded px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                language === 'ps'
                  ? 'bg-surface-raised text-ink-primary'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              پښتو
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              aria-pressed={language === 'en'}
              className={`rounded px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                language === 'en'
                  ? 'bg-surface-raised text-ink-primary'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              English
            </button>
          </div>
        </div>
        <p className="text-[11px] leading-relaxed text-ink-muted">{t.privacyShort}</p>
      </footer>
    </aside>
  );
}
