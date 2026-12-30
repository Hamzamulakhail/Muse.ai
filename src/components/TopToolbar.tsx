import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Home,
  PanelLeftOpen,
  Power,
  RotateCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { getStrings, getTextDir } from '../lib/i18n';
import {
  getPlatformHomeUrl,
  getPlatformHost,
  normalizePlatform,
  type Account,
  type AccountViewState,
  type AppLanguage,
} from '../types/account';

interface TopToolbarProps {
  language: AppLanguage;
  sidebarCollapsed: boolean;
  activeAccount: Account | null;
  viewState?: AccountViewState;
  isElectron: boolean;
  onExpandSidebar: () => void;
  onOpenAccount: () => void;
  onCloseAccount: () => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onHome: () => void;
  onUpload: () => void;
  onOpenExternal: () => void;
}

function formatHost(rawUrl: string | undefined, account: Account | null): string {
  const fallbackHost = getPlatformHost(account?.platform);
  try {
    const parsed = new URL(rawUrl || getPlatformHomeUrl(account?.platform));
    return parsed.hostname || fallbackHost;
  } catch {
    return fallbackHost;
  }
}

export function TopToolbar({
  language,
  sidebarCollapsed,
  activeAccount,
  viewState,
  isElectron,
  onExpandSidebar,
  onOpenAccount,
  onCloseAccount,
  onBack,
  onForward,
  onReload,
  onHome,
  onUpload,
  onOpenExternal,
}: TopToolbarProps) {
  const t = getStrings(language);
  const dir = getTextDir(language);
  const isRtl = dir === 'rtl';

  const isOpen = Boolean(viewState?.isOpen);
  const canBack = Boolean(isElectron && isOpen && viewState?.canGoBack);
  const canForward = Boolean(isElectron && isOpen && viewState?.canGoForward);
  const isLoading = Boolean(isOpen && viewState?.isLoading);
  const isTikTok = normalizePlatform(activeAccount?.platform) === 'tiktok';
  const host = formatHost(viewState?.url, activeAccount);

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const ForwardIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <header
      dir={dir}
      className={`app-drag relative flex h-[48px] w-full shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-surface pl-3.5 text-ink-primary select-none ${
        isElectron ? 'pr-[144px]' : 'pr-3.5'
      }`}
    >
      {/* Active account context */}
      <div className="flex min-w-0 items-center gap-2.5">
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={onExpandSidebar}
            title={t.showSidebar}
            aria-label={t.showSidebar}
            className="app-no-drag inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}

        {activeAccount ? (
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              style={{ backgroundColor: activeAccount.color }}
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${isOpen ? 'opacity-100' : 'opacity-50'}`}
            />
            <span className="truncate text-[14px] font-semibold text-ink-primary">
              {activeAccount.name}
            </span>
            <span aria-hidden="true" className="text-ink-muted">
              ·
            </span>
            <span
              dir={isOpen ? 'ltr' : dir}
              className={`truncate text-[12px] ${
                isOpen ? 'font-mono text-ink-muted' : 'text-ink-muted'
              }`}
            >
              {isOpen ? host : t.statusClosed}
            </span>
            {activeAccount.wgEnabled && isOpen && (
              <ShieldCheck
                aria-label="WireGuard Kill Switch active"
                className="h-3.5 w-3.5 shrink-0 text-emerald-400"
              />
            )}
            {isLoading && (
              <>
                <span aria-hidden="true" className="text-ink-muted">
                  ·
                </span>
                <span className="shrink-0 whitespace-nowrap text-[12px] text-accent">
                  {t.statusLoading}
                </span>
              </>
            )}
          </div>
        ) : (
          <span className="truncate text-[13.5px] font-medium text-ink-secondary">
            {t.appSubtitle}
          </span>
        )}
      </div>

      {/* View navigation & power controls */}
      {activeAccount && (
        <div className="app-no-drag flex shrink-0 items-center gap-1">
          {isOpen && (
            <>
              <button
                type="button"
                onClick={onBack}
                disabled={!canBack}
                title={t.back}
                aria-label={t.back}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-accent"
              >
                <BackIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onForward}
                disabled={!canForward}
                title={t.forward}
                aria-label={t.forward}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-accent"
              >
                <ForwardIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onReload}
                disabled={!isElectron}
                title={t.reload}
                aria-label={t.reload}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-accent"
              >
                <RotateCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onHome}
                disabled={!isElectron}
                title={t.home}
                aria-label={t.home}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-accent"
              >
                <Home className="h-4 w-4" />
              </button>
              {isTikTok && (
                <button
                  type="button"
                  onClick={onUpload}
                  disabled={!isElectron}
                  title={t.uploadVideo}
                  aria-label={t.uploadVideo}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 text-[12px] font-semibold whitespace-nowrap text-emerald-300 transition-colors duration-150 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-emerald-400"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.uploadVideo}</span>
                </button>
              )}
              {isElectron && (
                <button
                  type="button"
                  onClick={onOpenExternal}
                  title={t.openInBrowser}
                  aria-label={t.openInBrowser}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              )}
              <span aria-hidden="true" className="mx-1 h-4 w-px bg-border-subtle" />
            </>
          )}

          <button
            type="button"
            onClick={isOpen ? onCloseAccount : onOpenAccount}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
              isOpen
                ? 'border-border-strong bg-canvas text-ink-secondary hover:border-danger/70 hover:text-danger'
                : 'border-accent/60 bg-accent text-white hover:bg-accent-hover'
            }`}
          >
            <Power className="h-3.5 w-3.5 shrink-0" />
            <span>{isOpen ? t.closeAccount : t.openAccount}</span>
          </button>
        </div>
      )}

      {/* Subtle loading indicator bar */}
      {isLoading && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] overflow-hidden bg-border-subtle"
        >
          <div className="h-full w-1/3 bg-accent opacity-90" />
        </div>
      )}
    </header>
  );
}
