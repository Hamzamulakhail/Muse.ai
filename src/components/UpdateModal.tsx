import { useEffect } from 'react';
import { ArrowUpCircle, CheckCircle2, Download, Loader2, RefreshCw, X } from 'lucide-react';
import { getStrings, getTextDir } from '../lib/i18n';
import type { AppLanguage, UpdateState } from '../types/account';

interface UpdateModalProps {
  language: AppLanguage;
  updateState: UpdateState;
  onCheck: () => Promise<void>;
  onDownload: () => Promise<void>;
  onInstall: () => Promise<void>;
  onClose: () => void;
}

export function UpdateModal({
  language,
  updateState,
  onCheck,
  onDownload,
  onInstall,
  onClose,
}: UpdateModalProps) {
  const t = getStrings(language);
  const dir = getTextDir(language);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const { status, currentVersion, latestVersion, percent = 0, error } = updateState;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
      dir={dir}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-xl border border-border-strong bg-surface p-6 text-ink-primary shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 id="update-modal-title" className="text-[17px] font-semibold text-ink-primary">
            {t.updateModalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            title={t.close}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <dl className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-canvas p-3.5 text-[13px]">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-ink-muted">{t.updateCurrentVersion}</dt>
            <dd dir="ltr" className="font-mono text-ink-primary tabular-nums">
              v{currentVersion}
            </dd>
          </div>
          {latestVersion && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-muted">{t.updateLatestVersion}</dt>
              <dd dir="ltr" className="font-mono text-accent tabular-nums">
                v{latestVersion}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-5 min-h-[56px] text-[13.5px] leading-relaxed">
          {status === 'checking' && (
            <p className="inline-flex items-center gap-2 text-ink-secondary">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>{t.updateChecking}</span>
            </p>
          )}

          {status === 'up-to-date' && (
            <p className="inline-flex items-center gap-2 text-[#22C55E]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{t.updateUpToDate}</span>
            </p>
          )}

          {status === 'available' && latestVersion && (
            <p className="inline-flex items-center gap-2 text-ink-primary">
              <ArrowUpCircle className="h-4 w-4 shrink-0 text-accent" />
              <span>{t.updateAvailable(latestVersion)}</span>
            </p>
          )}

          {status === 'downloading' && (
            <div className="flex flex-col gap-2">
              <p className="text-ink-secondary tabular-nums">{t.updateDownloading(percent)}</p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
                <div
                  className="h-full bg-accent transition-all duration-150"
                  style={{ width: `${Math.max(4, Math.min(100, percent))}%` }}
                />
              </div>
            </div>
          )}

          {status === 'downloaded' && latestVersion && (
            <p className="inline-flex items-center gap-2 text-[#22C55E]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{t.updateDownloaded(latestVersion)}</span>
            </p>
          )}

          {status === 'unavailable' && <p className="text-ink-muted">{t.updateUnavailable}</p>}

          {status === 'error' && (
            <p role="alert" className="text-danger">
              {error || t.genericError}
            </p>
          )}

          {status === 'idle' && <p className="text-ink-muted">{t.updateManualHint}</p>}
        </div>

        {status !== 'idle' && (
          <p className="mt-2 text-[11.5px] leading-relaxed text-ink-muted">{t.updateManualHint}</p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border-strong px-4 text-[13px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
          >
            {t.close}
          </button>

          {status === 'available' && (
            <button
              type="button"
              onClick={() => void onDownload()}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-[13px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.updateDownloadBtn}</span>
            </button>
          )}

          {status === 'downloaded' && (
            <button
              type="button"
              onClick={() => void onInstall()}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-5 text-[13px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-[#22C55E] focus-visible:outline-2 focus-visible:outline-[#22C55E]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.updateInstallBtn}</span>
            </button>
          )}

          {(status === 'idle' ||
            status === 'up-to-date' ||
            status === 'error' ||
            status === 'unavailable') && (
            <button
              type="button"
              onClick={() => void onCheck()}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-[13px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-accent"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.updateCheckNowBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
