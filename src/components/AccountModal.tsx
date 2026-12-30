import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, ChevronDown, FileKey2, Shield, Trash2, Upload, X } from 'lucide-react';
import { getStrings, getTextDir } from '../lib/i18n';
import {
  ACCOUNT_COLORS,
  normalizePlatform,
  type AccountPlatform,
  type AppLanguage,
} from '../types/account';

interface AccountModalProps {
  language: AppLanguage;
  mode: 'create' | 'rename';
  accountId?: string;
  initialName?: string;
  initialColor?: string;
  initialPlatform?: AccountPlatform;
  initialProxyUrl?: string;
  initialWgEnabled?: boolean;
  wgConfigName?: string;
  wgHasConfig?: boolean;
  onImportWgConfig?: () => Promise<{ ok: boolean; canceled?: boolean; fileName?: string; error?: string }>;
  onRemoveWgConfig?: () => Promise<void>;
  onSubmit: (
    name: string,
    color: string,
    proxyUrl: string,
    wgEnabled: boolean,
    platform: AccountPlatform,
  ) => Promise<void>;
  onClose: () => void;
}

const ALLOWED_PROXY_SCHEMES = new Set(['http:', 'https:', 'socks4:', 'socks5:']);

export function AccountModal({
  language,
  mode,
  initialName = '',
  initialColor = ACCOUNT_COLORS[0],
  initialPlatform = 'muse',
  initialProxyUrl = '',
  initialWgEnabled = false,
  wgConfigName,
  wgHasConfig = false,
  onImportWgConfig,
  onRemoveWgConfig,
  onSubmit,
  onClose,
}: AccountModalProps) {
  const t = getStrings(language);
  const dir = getTextDir(language);

  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [platform, setPlatform] = useState<AccountPlatform>(normalizePlatform(initialPlatform));
  const [proxyUrl, setProxyUrl] = useState(initialProxyUrl);
  const [wgEnabled, setWgEnabled] = useState(initialWgEnabled);
  const [currentWgName, setCurrentWgName] = useState<string | undefined>(wgConfigName);
  const [hasWgFile, setHasWgFile] = useState<boolean>(wgHasConfig);
  const [wgBusy, setWgBusy] = useState(false);
  const [wgMessage, setWgMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    setCurrentWgName(wgConfigName);
    setHasWgFile(wgHasConfig);
  }, [wgConfigName, wgHasConfig]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleImportFile = async () => {
    if (!onImportWgConfig) return;
    setWgBusy(true);
    setWgMessage(null);
    setError(null);
    try {
      const res = await onImportWgConfig();
      if (res.ok && res.fileName) {
        setHasWgFile(true);
        setCurrentWgName(res.fileName);
        setWgEnabled(true);
      } else if (!res.canceled && res.error) {
        setWgMessage(res.error);
      }
    } catch (err) {
      setWgMessage(err instanceof Error ? err.message : t.genericError);
    } finally {
      setWgBusy(false);
    }
  };

  const handleRemoveFile = async () => {
    if (!onRemoveWgConfig) return;
    setWgBusy(true);
    setWgMessage(null);
    try {
      await onRemoveWgConfig();
      setHasWgFile(false);
      setCurrentWgName(undefined);
    } finally {
      setWgBusy(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.accountNameRequired);
      inputRef.current?.focus();
      return;
    }
    if (trimmed.length > 60) {
      setError(t.accountNameTooLong);
      return;
    }

    const trimmedProxy = proxyUrl.trim();
    if (trimmedProxy) {
      try {
        const parsed = new URL(trimmedProxy);
        if (!ALLOWED_PROXY_SCHEMES.has(parsed.protocol) || !parsed.hostname) {
          setError(t.proxyInvalid);
          return;
        }
      } catch {
        setError(t.proxyInvalid);
        return;
      }
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(trimmed, color, trimmedProxy, wgEnabled, platform);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.genericError);
      setSubmitting(false);
    }
  };

  const title = mode === 'create' ? t.addModalTitle : t.renameModalTitle;
  const submitLabel = mode === 'create' ? t.add : t.save;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      dir={dir}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-[460px] overflow-y-auto rounded-xl border border-border-strong bg-surface p-6 text-ink-primary shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 id="account-modal-title" className="text-[17px] font-semibold text-ink-primary">
            {title}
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

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {mode === 'create' ? (
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-medium text-ink-secondary">{t.platformLabel}</span>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border-subtle bg-canvas p-1">
                <button
                  type="button"
                  onClick={() => setPlatform('muse')}
                  aria-pressed={platform === 'muse'}
                  className={`h-8 rounded-md text-[12.5px] font-medium transition-colors ${
                    platform === 'muse'
                      ? 'bg-accent text-white font-semibold'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {t.platformMuse}
                </button>
                <button
                  type="button"
                  onClick={() => setPlatform('tiktok')}
                  aria-pressed={platform === 'tiktok'}
                  className={`h-8 rounded-md text-[12.5px] font-medium transition-colors ${
                    platform === 'tiktok'
                      ? 'bg-accent text-white font-semibold'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {t.platformTikTok}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-[12.5px]">
              <span className="text-ink-muted">{t.platformLabel}</span>
              <span className="font-semibold text-ink-primary">
                {platform === 'tiktok' ? t.platformTikTok : t.platformMuse}
              </span>
            </div>
          )}

          {/* Account name */}
          <div className="flex flex-col gap-2">
            <label
              htmlFor="account-name-input"
              className="text-[13px] font-medium text-ink-secondary"
            >
              {t.accountNameLabel}
            </label>
            <input
              ref={inputRef}
              id="account-name-input"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t.accountNamePlaceholder}
              className="h-10 w-full rounded-lg border border-border-strong bg-canvas px-3 text-[14px] text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:border-accent focus:outline-none"
            />
          </div>

          {/* Color picker */}
          <div className="flex flex-col gap-2.5">
            <span className="text-[13px] font-medium text-ink-secondary">
              {t.markerColorLabel}
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {ACCOUNT_COLORS.map((swatch) => {
                const selected = color.toUpperCase() === swatch.toUpperCase();
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={swatch}
                    aria-pressed={selected}
                    style={{ backgroundColor: swatch }}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      selected ? 'ring-2 ring-white ring-offset-2 ring-offset-surface' : ''
                    }`}
                  >
                    {selected && <Check className="h-4 w-4 text-white" strokeWidth={2.5} />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* WireGuard Kill Switch (.conf) card */}
          <div className="rounded-xl border border-border-subtle bg-canvas/70 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <Shield
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    wgEnabled ? 'text-emerald-400' : 'text-ink-muted'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink-primary">{t.wgSectionTitle}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-muted">
                    {t.wgToggleLabel}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={wgEnabled}
                aria-label={t.wgSectionTitle}
                onClick={() => setWgEnabled((prev) => !prev)}
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  wgEnabled ? 'bg-emerald-500' : 'bg-border-strong'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${
                    wgEnabled
                      ? dir === 'rtl'
                        ? '-translate-x-6'
                        : 'translate-x-6'
                      : dir === 'rtl'
                        ? '-translate-x-1'
                        : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <p className="mt-2.5 text-[11.5px] leading-relaxed text-ink-muted">{t.wgToggleHint}</p>

            {mode === 'rename' ? (
              <div className="mt-3 flex flex-col gap-2 border-t border-border-subtle pt-3">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-2">
                  <span className="flex min-w-0 items-center gap-2 text-[12px]">
                    <FileKey2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                    <span
                      dir={hasWgFile ? 'ltr' : dir}
                      className={`truncate ${
                        hasWgFile ? 'font-mono text-ink-primary' : 'text-ink-muted'
                      }`}
                    >
                      {hasWgFile ? currentWgName || 'wireguard.conf' : t.wgNoConfig}
                    </span>
                  </span>

                  {hasWgFile && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveFile()}
                      disabled={wgBusy}
                      title={t.wgRemoveFile}
                      aria-label={t.wgRemoveFile}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-muted transition-colors hover:bg-danger-bg/50 hover:text-danger disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleImportFile()}
                  disabled={wgBusy}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface-raised px-3 text-[12.5px] font-medium text-ink-primary transition-colors hover:border-accent/60 hover:bg-surface-hover disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span>{hasWgFile ? t.wgReplaceFile : t.wgSelectFile}</span>
                </button>

                {wgMessage && (
                  <p role="alert" className="text-[11.5px] text-danger">
                    {wgMessage}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2.5 border-t border-border-subtle pt-2.5 text-[11.5px] text-ink-secondary">
                {t.wgSaveFirstHint}
              </p>
            )}
          </div>

          {/* Collapsible manual proxy fallback */}
          <details className="group rounded-lg border border-border-subtle bg-canvas/40 px-3 py-2">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[12px] font-medium text-ink-secondary hover:text-ink-primary">
              <span>{t.advancedProxyToggle}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 flex flex-col gap-2 pb-1">
              <input
                id="account-proxy-input"
                type="text"
                dir="ltr"
                value={proxyUrl}
                onChange={(e) => {
                  setProxyUrl(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={t.proxyPlaceholder}
                className="h-9 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-mono text-[12px] text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:border-accent focus:outline-none"
              />
              <p className="text-[11px] leading-relaxed text-ink-muted">{t.proxyHint}</p>
            </div>
          </details>

          {error && (
            <p role="alert" className="text-[12.5px] text-danger">
              {error}
            </p>
          )}

          <div className="mt-1 flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border-strong px-4 text-[13px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-accent px-5 text-[13px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-accent-hover active:bg-accent-pressed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
