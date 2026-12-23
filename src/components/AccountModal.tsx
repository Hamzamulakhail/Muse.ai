import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import { getStrings, getTextDir } from '../lib/i18n';
import { ACCOUNT_COLORS, type AppLanguage } from '../types/account';

interface AccountModalProps {
  language: AppLanguage;
  mode: 'create' | 'rename';
  initialName?: string;
  initialColor?: string;
  initialProxyUrl?: string;
  onSubmit: (name: string, color: string, proxyUrl: string) => Promise<void>;
  onClose: () => void;
}

const ALLOWED_PROXY_SCHEMES = new Set(['http:', 'https:', 'socks4:', 'socks5:']);

export function AccountModal({
  language,
  mode,
  initialName = '',
  initialColor = ACCOUNT_COLORS[0],
  initialProxyUrl = '',
  onSubmit,
  onClose,
}: AccountModalProps) {
  const t = getStrings(language);
  const dir = getTextDir(language);

  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [proxyUrl, setProxyUrl] = useState(initialProxyUrl);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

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
      await onSubmit(trimmed, color, trimmedProxy);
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
        className="w-full max-w-[440px] rounded-xl border border-border-strong bg-surface p-6 text-ink-primary shadow-2xl"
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

          <div className="flex flex-col gap-2">
            <label
              htmlFor="account-proxy-input"
              className="text-[13px] font-medium text-ink-secondary"
            >
              {t.proxyLabel}
            </label>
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
              className="h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-mono text-[12.5px] text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:border-accent focus:outline-none"
            />
            <p className="text-[11.5px] leading-relaxed text-ink-muted">{t.proxyHint}</p>
          </div>

          {error && (
            <p role="alert" className="text-[12.5px] text-danger">
              {error}
            </p>
          )}

          <div className="mt-1 flex items-center justify-end gap-2.5 pt-2">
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
