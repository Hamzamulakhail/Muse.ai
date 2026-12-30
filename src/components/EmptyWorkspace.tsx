import {
  AlertCircle,
  ExternalLink,
  Loader2,
  Plus,
  Power,
  RotateCw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { getStrings, getTextDir } from '../lib/i18n';
import {
  getPartitionName,
  getPlatformHomeUrl,
  type Account,
  type AccountViewState,
  type AppLanguage,
} from '../types/account';
import { BrandMark } from './BrandMark';

interface EmptyWorkspaceProps {
  language: AppLanguage;
  hasAccounts: boolean;
  activeAccount: Account | null;
  viewState?: AccountViewState;
  isElectron: boolean;
  onAddAccount: () => void;
  onOpenAccount: () => void;
  onEditAccount: () => void;
  onTurnOffWg: () => void;
  onReload: () => void;
  onOpenExternal: () => void;
}

export function EmptyWorkspace({
  language,
  hasAccounts,
  activeAccount,
  viewState,
  isElectron,
  onAddAccount,
  onOpenAccount,
  onEditAccount,
  onTurnOffWg,
  onReload,
  onOpenExternal,
}: EmptyWorkspaceProps) {
  const t = getStrings(language);
  const dir = getTextDir(language);
  const isOpen = Boolean(viewState?.isOpen);
  const wgStatus = viewState?.wgStatus;

  if (!hasAccounts) {
    return (
      <div
        dir={dir}
        className="flex min-h-0 flex-1 items-center justify-center bg-canvas px-8 py-12"
      >
        <div className="flex max-w-[440px] flex-col items-center text-center">
          <BrandMark size={84} />
          <h2 className="mt-5 text-[22px] font-semibold leading-snug text-ink-primary [text-wrap:balance]">
            {t.emptyAccountsTitle}
          </h2>
          <p className="mt-2.5 text-[14px] leading-relaxed text-ink-secondary">
            {t.emptyAccountsBody}
          </p>
          <button
            type="button"
            onClick={onAddAccount}
            className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-[14px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-accent-hover active:bg-accent-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addFirstAccount}</span>
          </button>
          <p className="mt-6 text-[12px] text-ink-muted">{t.shortcutsHint}</p>
        </div>
      </div>
    );
  }

  // WireGuard connecting state — account stays strictly locked until handshake succeeds
  if (activeAccount && wgStatus === 'connecting') {
    return (
      <div
        dir={dir}
        className="flex min-h-0 flex-1 items-center justify-center bg-canvas px-8 py-12"
      >
        <div className="flex w-full max-w-[460px] flex-col items-center rounded-xl border border-amber-500/30 bg-surface p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/12">
            <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
          </div>
          <h2 className="mt-5 text-[18px] font-semibold text-ink-primary">
            {t.wgConnectingTitle}
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-secondary">
            {t.wgConnectingBody}
          </p>
          {activeAccount.wgConfigName && (
            <p dir="ltr" className="mt-4 rounded-md bg-canvas px-3 py-1.5 font-mono text-[12px] text-ink-muted">
              {activeAccount.wgConfigName}
            </p>
          )}
        </div>
      </div>
    );
  }

  // Strict Kill Switch blocked state — account stayed CLOSED so real IP never leaked
  if (activeAccount && !isOpen && (wgStatus === 'error' || (activeAccount.wgEnabled && viewState?.wgError))) {
    return (
      <div
        dir={dir}
        className="flex min-h-0 flex-1 items-center justify-center bg-canvas px-8 py-12"
      >
        <div className="flex w-full max-w-[500px] flex-col items-center rounded-xl border border-danger/35 bg-surface p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-danger-bg/60">
            <ShieldAlert className="h-6 w-6 text-danger" />
          </div>
          <h2 className="mt-5 text-[18px] font-semibold text-ink-primary">{t.wgBlockedTitle}</h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-secondary">
            {t.wgErrorText(viewState?.wgError)}
          </p>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-muted">{t.wgBlockedBody}</p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenAccount}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-[13px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-accent"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{t.retry}</span>
            </button>
            <button
              type="button"
              onClick={onEditAccount}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface-raised px-4 text-[13px] font-medium whitespace-nowrap text-ink-primary transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{t.openSettings}</span>
            </button>
            <button
              type="button"
              onClick={onTurnOffWg}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border-subtle px-4 text-[12.5px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-danger"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>{t.wgQuickOn}</span>
            </button>
          </div>

          <p className="mt-4 text-[11.5px] text-ink-muted">{t.wgTurnOffHint}</p>
        </div>
      </div>
    );
  }

  // Account is explicitly CLOSED (zero internet / IP access until opened)
  if (activeAccount && !isOpen) {
    return (
      <div
        dir={dir}
        className="flex min-h-0 flex-1 items-center justify-center bg-canvas px-8 py-12"
      >
        <div className="flex w-full max-w-[480px] flex-col items-center rounded-xl border border-border-subtle bg-surface p-8 text-center">
          <BrandMark size={64} />
          <h2 className="mt-5 text-[19px] font-semibold text-ink-primary">
            {activeAccount.name} — {t.closedAccountTitle}
          </h2>
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-secondary">
            {t.closedAccountBody}
          </p>

          <dl className="mt-5 flex w-full flex-col gap-2 border-y border-border-subtle py-3.5 text-[12.5px]">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-muted">{t.previewSessionLabel}</dt>
              <dd dir="ltr" className="truncate font-mono text-[12px] text-ink-secondary">
                {getPartitionName(activeAccount.id)}
              </dd>
            </div>
            {activeAccount.wgEnabled && (
              <div className="flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-1.5 text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>WireGuard</span>
                </dt>
                <dd dir="ltr" className="truncate font-mono text-[12px] text-ink-secondary">
                  {activeAccount.wgHasConfig
                    ? activeAccount.wgConfigName || 'wireguard.conf'
                    : t.wgNoConfig}
                </dd>
              </div>
            )}
            {activeAccount.proxyUrl && !activeAccount.wgEnabled && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink-muted">{t.previewProxyLabel}</dt>
                <dd dir="ltr" className="truncate font-mono text-[12px] text-ink-secondary">
                  {activeAccount.proxyUrl}
                </dd>
              </div>
            )}
          </dl>

          <button
            type="button"
            onClick={onOpenAccount}
            className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-accent px-6 text-[14px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-accent-hover active:bg-accent-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Power className="h-4 w-4" />
            <span>{t.openAccount}</span>
          </button>

          <p className="mt-4 text-[12px] leading-relaxed text-ink-muted">{t.closedAccountHint}</p>
        </div>
      </div>
    );
  }

  if (isElectron && activeAccount && viewState?.error) {
    return (
      <div
        dir={dir}
        className="flex min-h-0 flex-1 items-center justify-center bg-canvas px-8 py-12"
      >
        <div className="flex max-w-[460px] flex-col items-center text-center">
          <AlertCircle className="h-10 w-10 text-danger" />
          <h2 className="mt-4 text-[18px] font-semibold text-ink-primary">{t.loadErrorTitle}</h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-secondary">{t.loadErrorHint}</p>
          <p dir="ltr" className="mt-3 font-mono text-[12px] text-ink-muted">
            {viewState.error}
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={onReload}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-[13px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-accent"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{t.retry}</span>
            </button>
            <button
              type="button"
              onClick={onOpenExternal}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border-strong px-4 text-[13px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t.openInBrowser}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isElectron && activeAccount && isOpen) {
    return (
      <div
        dir={dir}
        className="flex min-h-0 flex-1 items-center justify-center bg-canvas px-8 py-12"
      >
        <div className="w-full max-w-[540px] rounded-xl border border-border-subtle bg-surface p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-surface-raised">
            <ShieldCheck className="h-6 w-6 text-accent" />
          </div>
          <h2 className="text-[18px] font-semibold text-ink-primary">{t.previewNoticeTitle}</h2>
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-secondary">
            {t.previewNoticeBody}
          </p>

          <dl className="mt-6 flex flex-col gap-2.5 border-y border-border-subtle py-4 text-[13px]">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-muted">{t.accountNameLabel}</dt>
              <dd className="flex min-w-0 items-center gap-2 font-medium text-ink-primary">
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: activeAccount.color }}
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                />
                <span className="truncate">{activeAccount.name}</span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-muted">{t.previewUrlLabel}</dt>
              <dd dir="ltr" className="font-mono text-[12.5px] text-ink-secondary">
                {getPlatformHomeUrl(activeAccount.platform)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-muted">{t.previewSessionLabel}</dt>
              <dd dir="ltr" className="truncate font-mono text-[12px] text-ink-secondary">
                {getPartitionName(activeAccount.id)}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[12px] leading-relaxed text-ink-muted">
            {t.previewIsolationNote}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div dir={dir} className="flex min-h-0 flex-1 items-center justify-center bg-canvas px-8">
      {!activeAccount && (
        <div className="max-w-[380px] text-center">
          <h2 className="text-[17px] font-semibold text-ink-primary">{t.noActiveAccountTitle}</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
            {t.noActiveAccountBody}
          </p>
        </div>
      )}
    </div>
  );
}
