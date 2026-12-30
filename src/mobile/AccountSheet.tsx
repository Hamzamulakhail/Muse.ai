import { AnimatePresence, motion } from 'framer-motion';
import { Check, Shield, Trash2, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import {
  ACCOUNT_COLORS,
  normalizePlatform,
  type AccountPlatform,
  type AppLanguage,
} from '../types/account';
import { GlassSwitch, LiquidSegmentedControl } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import type { MobileAccount, MobileTunnelConfig } from './mobileTypes';
import { TunnelConfigFields } from './TunnelConfigFields';

interface AccountSheetProps {
  open: boolean;
  language: AppLanguage;
  mode: 'create' | 'edit';
  defaultPlatform?: AccountPlatform;
  account?: MobileAccount;
  onClose: () => void;
  onSave: (payload: {
    name: string;
    color: string;
    platform: AccountPlatform;
    tunnel: Partial<MobileTunnelConfig>;
    passwordDraft?: string;
  }) => void;
  onImportWgFile?: (
    id: string,
    fileName: string,
    content: string,
  ) => { ok: boolean; error?: string };
  onRemoveWgFile?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export function AccountSheet({
  open,
  language,
  mode,
  defaultPlatform = 'muse',
  account,
  onClose,
  onSave,
  onImportWgFile,
  onRemoveWgFile,
  onDelete,
}: AccountSheetProps) {
  const t = getMobileStrings(language);
  const dir = getMobileDir(language);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(account?.name ?? '');
  const [color, setColor] = useState<string>(account?.color ?? ACCOUNT_COLORS[0]);
  const [platform, setPlatform] = useState<AccountPlatform>(
    account ? normalizePlatform(account.platform) : defaultPlatform,
  );
  const [tunnelDraft, setTunnelDraft] = useState<MobileTunnelConfig>(
    account?.tunnel ?? {
      mode: 'wireguard',
      enabled: false,
      sshPort: '22',
      sslSubMode: 'ssh-ssl',
      sslPort: '443',
    },
  );
  const [passwordDraft, setPasswordDraft] = useState('');
  const [wgMsg, setWgMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const mergedTunnel: MobileTunnelConfig = {
    ...tunnelDraft,
    wgHasConfig: account?.tunnel.wgHasConfig ?? tunnelDraft.wgHasConfig,
    wgConfigName: account?.tunnel.wgConfigName ?? tunnelDraft.wgConfigName,
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.nameRequired);
      return;
    }
    onSave({
      name: trimmed.slice(0, 60),
      color,
      platform,
      tunnel: {
        mode: mergedTunnel.mode,
        enabled: mergedTunnel.enabled,
        sshHost: (mergedTunnel.sshHost ?? '').trim(),
        sshPort: (mergedTunnel.sshPort ?? '').trim() || '22',
        sshUsername: (mergedTunnel.sshUsername ?? '').trim(),
        sshPayload: mergedTunnel.sshPayload ?? '',
        sshProxyHost: (mergedTunnel.sshProxyHost ?? '').trim(),
        sshProxyPort: (mergedTunnel.sshProxyPort ?? '').trim() || '8080',
        sslSubMode: mergedTunnel.sslSubMode ?? 'ssh-ssl',
        sslHost: (mergedTunnel.sslHost ?? '').trim(),
        sslPort: (mergedTunnel.sslPort ?? '').trim() || '443',
        sslSni: (mergedTunnel.sslSni ?? '').trim(),
        sslUsername: (mergedTunnel.sslUsername ?? '').trim(),
      },
      passwordDraft: passwordDraft || undefined,
    });
    setPasswordDraft('');
    onClose();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !account || !onImportWgFile) return;
    try {
      const content = await file.text();
      const res = onImportWgFile(account.id, file.name, content);
      if (res.ok) {
        setTunnelDraft((prev) => ({ ...prev, mode: 'wireguard', enabled: true }));
        setWgMsg(null);
      } else {
        setWgMsg(res.error || t.wgInvalidFile);
      }
    } catch {
      setWgMsg(t.wgInvalidFile);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label={t.cancel}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 z-50 bg-black/65 backdrop-blur-[3px]"
          />

          <motion.div
            dir={dir}
            role="dialog"
            aria-modal="true"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="absolute inset-x-0 bottom-0 z-50 max-h-[90%] overflow-y-auto rounded-t-[30px] border-t border-white/15 bg-[#111620] px-5 pt-3 pb-7 shadow-[0_-20px_50px_rgba(0,0,0,0.75)]"
          >
            <div className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-white/20" />

            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-white">
                {mode === 'create' ? t.createAccountTitle : t.editAccountTitle}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.cancel}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/65 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {confirmDelete && account && onDelete ? (
              <div className="flex flex-col gap-4 py-3 text-center">
                <p className="text-[16px] font-bold text-white">{t.confirmDeleteTitle}</p>
                <p className="text-[13px] text-white/55">{t.confirmDeleteBody(account.name)}</p>
                <div className="mt-2 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="h-11 rounded-full border border-white/15 bg-white/[0.06] text-[13.5px] font-semibold text-white"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(account.id);
                      onClose();
                    }}
                    className="h-11 rounded-full bg-rose-500 text-[13.5px] font-semibold text-white"
                  >
                    {t.confirmDeleteYes}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".conf,text/plain"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />

                {mode === 'create' ? (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12.5px] font-medium text-white/65">
                      {t.platformLabel}
                    </span>
                    <LiquidSegmentedControl<AccountPlatform>
                      layoutId="sheet-platform-pill"
                      value={platform}
                      onChange={setPlatform}
                      options={[
                        { value: 'muse', label: t.platformMuse },
                        { value: 'tiktok', label: t.platformTikTok },
                      ]}
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-[12.5px]">
                    <span className="text-white/55">{t.platformLabel}</span>
                    <span className="font-semibold text-white">
                      {platform === 'tiktok' ? t.platformTikTok : t.platformMuse}
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label className="text-[12.5px] font-medium text-white/65">{t.nameLabel}</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={t.namePlaceholder}
                    className="h-11 rounded-2xl border border-white/12 bg-black/30 px-3.5 text-[14px] text-white placeholder:text-white/32 focus:border-sky-400/60 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[12.5px] font-medium text-white/65">{t.colorLabel}</span>
                  <div className="flex flex-wrap gap-2.5">
                    {ACCOUNT_COLORS.map((swatch) => {
                      const active = color.toUpperCase() === swatch.toUpperCase();
                      return (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => setColor(swatch)}
                          style={{ backgroundColor: swatch }}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-transform ${
                            active
                              ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#111620]'
                              : ''
                          }`}
                        >
                          {active && <Check className="h-4 w-4 text-white" strokeWidth={2.6} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3-mode Tunnel Kill Switch section (HTTP Injector style) */}
                <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5">
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-[13px] font-semibold text-white">
                      <Shield
                        className={`h-4 w-4 ${mergedTunnel.enabled ? 'text-emerald-400' : 'text-white/45'}`}
                      />
                      <span>{t.tunnelToggleLabel}</span>
                    </span>
                    <GlassSwitch
                      checked={mergedTunnel.enabled}
                      onChange={(enabled) => setTunnelDraft((prev) => ({ ...prev, enabled }))}
                      accent="emerald"
                      ariaLabel={t.tunnelToggleLabel}
                      size="sm"
                    />
                  </div>
                  <p className="mb-3 text-[11px] leading-relaxed text-white/45">
                    {t.tunnelToggleHint}
                  </p>

                  <TunnelConfigFields
                    layoutPrefix="sheet-tunnel"
                    accountId={mode === 'edit' ? account?.id : undefined}
                    language={language}
                    tunnel={mergedTunnel}
                    passwordDraft={passwordDraft}
                    onPasswordDraftChange={setPasswordDraft}
                    onChange={(patch) => setTunnelDraft((prev) => ({ ...prev, ...patch }))}
                    onPickWgFile={
                      mode === 'edit' && account && onImportWgFile
                        ? () => fileRef.current?.click()
                        : undefined
                    }
                    onRemoveWgFile={
                      mode === 'edit' && account && onRemoveWgFile
                        ? () => onRemoveWgFile(account.id)
                        : undefined
                    }
                  />

                  {wgMsg && <p className="mt-2 text-[11.5px] text-rose-300">{wgMsg}</p>}
                </div>

                {error && <p className="text-[12px] text-rose-300">{error}</p>}

                <div className="mt-1 flex items-center gap-2.5">
                  {mode === 'edit' && account && onDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      aria-label={t.delete}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-rose-400/30 bg-rose-500/12 text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-gradient-to-r from-[#BEF264] to-[#84CC16] text-[14px] font-bold text-[#071104] shadow-[0_10px_24px_rgba(163,230,53,0.28)]"
                  >
                    {mode === 'create' ? t.add : t.save}
                  </motion.button>
                </div>
              </form>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
