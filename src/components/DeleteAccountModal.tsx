import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getStrings, getTextDir } from '../lib/i18n';
import type { Account, AppLanguage } from '../types/account';

interface DeleteAccountModalProps {
  language: AppLanguage;
  account: Account;
  onConfirm: (clearData: boolean) => Promise<void>;
  onClose: () => void;
}

export function DeleteAccountModal({
  language,
  account,
  onConfirm,
  onClose,
}: DeleteAccountModalProps) {
  const t = getStrings(language);
  const dir = getTextDir(language);

  const [clearData, setClearData] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(clearData);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.genericError);
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      dir={dir}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] rounded-xl border border-border-strong bg-surface p-6 text-ink-primary shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="delete-modal-title" className="text-[17px] font-semibold text-ink-primary">
            {t.deleteModalTitle}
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

        <p className="text-[14px] leading-relaxed text-ink-secondary">
          {t.deleteModalBody(account.name)}
        </p>

        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border border-border-subtle bg-canvas p-3.5 transition-colors duration-150 hover:border-border-strong">
          <input
            type="checkbox"
            checked={clearData}
            onChange={(e) => setClearData(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-danger"
          />
          <span className="flex flex-col gap-1">
            <span className="text-[13px] font-medium text-ink-primary">
              {t.deleteClearSessionLabel}
            </span>
            <span className="text-[12px] leading-relaxed text-ink-muted">
              {t.deleteClearSessionHint}
            </span>
          </span>
        </label>

        {error && (
          <p role="alert" className="mt-3 text-[12.5px] text-danger">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border-strong px-4 text-[13px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-[#DC2626] px-5 text-[13px] font-semibold whitespace-nowrap text-white transition-colors duration-150 hover:bg-[#EF4444] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
          >
            {t.confirmDelete}
          </button>
        </div>
      </div>
    </div>
  );
}
