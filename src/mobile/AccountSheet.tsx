import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  FileKey2,
  Lock,
  Shield,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { ACCOUNT_COLORS, type AppLanguage } from '../types/account';
import { GlassSwitch, LiquidSegmentedControl } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import type { MobileAccount, MobileTunnelConfig, TunnelMode } from './mobileTypes';
import { isNativeAndroid, nativeHasSshPassword, nativeSaveSshPassword } from './nativeBridge';

interface AccountSheetProps {
  open: boolean;
  language: AppLanguage;
  mode: 'create' | 'edit';
  account?: MobileAccount;
  onClose: () => void;
  onSave: (payload: {
    name: string;
    color: string;
    tunnel: Partial<MobileTunnelConfig>;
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
  const [tunnelMode, setTunnelMode] = useState<TunnelMode>(account?.tunnel.mode ?? 'wireguard');
  const [tunnelEnabled, setTunnelEnabled] = useState(Boolean(account?.tunnel.enabled));
  const [sshHost, setSshHost] = useState(account?.tunnel.sshHost ?? '');
  const [sshPort, setSshPort] = useState(account?.tunnel.sshPort ?? '22');
  const [sshUsername, setSshUsername] = useState(account?.tunnel.sshUsername ?? '');
  const [sslHost, setSslHost] = useState(account?.tunnel.sslHost ?? '');
  const [sslPort, setSslPort] = useState(account?.tunnel.sslPort ?? '443');
  const [sslSni, setSslSni] = useState(account?.tunnel.sslSni ?? '');
  const [sshPassword, setSshPassword] = useState('');
  const [wgMsg, setWgMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isNative = isNativeAndroid();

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
      tunnel: {
        mode: tunnelMode,
        enabled: tunnelEnabled,
        sshHost: sshHost.trim(),
        sshPort: sshPort.trim() || '22',
        sshUsername: sshUsername.trim(),
        sslHost: sslHost.trim(),
        sslPort: sslPort.trim() || '443',
        sslSni: sslSni.trim(),
      },
    });
    if (isNative && mode === 'edit' && account && sshPassword) {
      nativeSaveSshPassword(account.id, sshPassword);
      setSshPassword('');
    }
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
        setTunnelMode('wireguard');
        setTunnelEnabled(true);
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
            className="absolute inset-x-0 bottom-0 z-50 max-h-[88%] overflow-y-auto rounded-t-[30px] border-t border-white/15 bg-[#111620] px-5 pt-3 pb-7 shadow-[0_-20px_50px_rgba(0,0,0,0.75)]"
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

                {/* 3-mode Tunnel Kill Switch section */}
                <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-[13px] font-semibold text-white">
                      <Shield
                        className={`h-4 w-4 ${tunnelEnabled ? 'text-emerald-400' : 'text-white/45'}`}
                      />
                      <span>{t.tunnelToggleLabel}</span>
                    </span>
                    <GlassSwitch
                      checked={tunnelEnabled}
                      onChange={setTunnelEnabled}
                      accent="emerald"
                      ariaLabel={t.tunnelToggleLabel}
                      size="sm"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">
                    {t.tunnelToggleHint}
                  </p>

                  <div className="mt-3">
                    <LiquidSegmentedControl<TunnelMode>
                      layoutId="sheet-tunnel-mode"
                      value={tunnelMode}
                      onChange={setTunnelMode}
                      options={[
                        {
                          value: 'wireguard',
                          label: t.modeWireGuard,
                          icon: <Shield className="h-3 w-3 shrink-0" />,
                        },
                        {
                          value: 'ssh',
                          label: t.modeSsh,
                          icon: <Terminal className="h-3 w-3 shrink-0" />,
                        },
                        {
                          value: 'ssl',
                          label: t.modeSsl,
                          icon: <Lock className="h-3 w-3 shrink-0" />,
                        },
                      ]}
                    />
                  </div>

                  {tunnelMode === 'wireguard' && mode === 'edit' && account && onImportWgFile && (
                    <div className="mt-3 flex items-center gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-2">
                        <FileKey2 className="h-3.5 w-3.5 shrink-0 text-white/45" />
                        <span
                          dir={account.tunnel.wgHasConfig ? 'ltr' : dir}
                          className={`truncate text-[11.5px] ${
                            account.tunnel.wgHasConfig ? 'font-mono text-white/85' : 'text-white/40'
                          }`}
                        >
                          {account.tunnel.wgHasConfig
                            ? account.tunnel.wgConfigName || 'wireguard.conf'
                            : t.wgNoFile}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.08] px-3 text-[11.5px] font-semibold text-white"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{account.tunnel.wgHasConfig ? t.wgReplaceConf : t.wgSelectConf}</span>
                      </button>
                      {account.tunnel.wgHasConfig && onRemoveWgFile && (
                        <button
                          type="button"
                          onClick={() => onRemoveWgFile(account.id)}
                          aria-label={t.wgRemoveConf}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-white/55 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {tunnelMode === 'ssh' && (
                    <div className="mt-3 flex flex-col gap-2">
                      <div className="grid grid-cols-[1fr_80px] gap-2">
                        <input
                          type="text"
                          dir="ltr"
                          value={sshHost}
                          onChange={(e) => setSshHost(e.target.value)}
                          placeholder="ssh.example.com"
                          className="h-9 rounded-xl border border-white/10 bg-black/35 px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          inputMode="numeric"
                          value={sshPort}
                          onChange={(e) => setSshPort(e.target.value.replace(/\D/g, '').slice(0, 5))}
                          placeholder="22"
                          className="h-9 rounded-xl border border-white/10 bg-black/35 px-2 text-center font-mono text-[12px] text-white focus:border-emerald-400/50 focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={sshUsername}
                        onChange={(e) => setSshUsername(e.target.value)}
                        placeholder={t.usernameLabel}
                        className="h-9 rounded-xl border border-white/10 bg-black/35 px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                      />
                      {isNative && mode === 'edit' && account && (
                        <input
                          type="password"
                          dir="ltr"
                          value={sshPassword}
                          onChange={(e) => setSshPassword(e.target.value)}
                          placeholder={
                            nativeHasSshPassword(account.id) ? t.passwordSaved : t.passwordLabel
                          }
                          className="h-9 rounded-xl border border-white/10 bg-black/35 px-3 font-mono text-[12px] text-white placeholder:text-white/35 focus:border-emerald-400/50 focus:outline-none"
                        />
                      )}
                    </div>
                  )}

                  {tunnelMode === 'ssl' && (
                    <div className="mt-3 flex flex-col gap-2">
                      <div className="grid grid-cols-[1fr_80px] gap-2">
                        <input
                          type="text"
                          dir="ltr"
                          value={sslHost}
                          onChange={(e) => setSslHost(e.target.value)}
                          placeholder="ssl.example.com"
                          className="h-9 rounded-xl border border-white/10 bg-black/35 px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          inputMode="numeric"
                          value={sslPort}
                          onChange={(e) => setSslPort(e.target.value.replace(/\D/g, '').slice(0, 5))}
                          placeholder="443"
                          className="h-9 rounded-xl border border-white/10 bg-black/35 px-2 text-center font-mono text-[12px] text-white focus:border-emerald-400/50 focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={sslSni}
                        onChange={(e) => setSslSni(e.target.value)}
                        placeholder={t.sniLabel}
                        className="h-9 rounded-xl border border-white/10 bg-black/35 px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                      />
                    </div>
                  )}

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
