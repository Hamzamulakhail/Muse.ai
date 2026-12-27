import { motion } from 'framer-motion';
import {
  FileKey2,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { AppLanguage } from '../types/account';
import { GlassSwitch, LiquidSegmentedControl } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import {
  type MobileAccount,
  type MobileTunnelConfig,
  type MobileViewState,
  type TunnelMode,
} from './mobileTypes';
import {
  isNativeAndroid,
  nativeClearSshPassword,
  nativeHasSshPassword,
  nativeSaveSshPassword,
} from './nativeBridge';

interface ShieldTabProps {
  language: AppLanguage;
  accounts: MobileAccount[];
  viewStates: Record<string, MobileViewState>;
  onUpdateTunnel: (id: string, patch: Partial<MobileTunnelConfig>) => void;
  onImportWgFile: (
    id: string,
    fileName: string,
    content: string,
  ) => { ok: boolean; error?: string };
  onRemoveWgFile: (id: string) => void;
}

export function ShieldTab({
  language,
  accounts,
  viewStates,
  onUpdateTunnel,
  onImportWgFile,
  onRemoveWgFile,
}: ShieldTabProps) {
  const t = getMobileStrings(language);
  const dir = getMobileDir(language);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [targetAccountId, setTargetAccountId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    accountId: string;
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const isNative = isNativeAndroid();
  const [sshDrafts, setSshDrafts] = useState<Record<string, string>>({});
  const [sshSavedMap, setSshSavedMap] = useState<Record<string, boolean>>({});
  const armedCount = accounts.filter((a) => a.tunnel.enabled).length;
  const hasError = accounts.some((a) => a.tunnel.enabled && viewStates[a.id]?.status === 'error');

  const triggerFilePicker = (accountId: string) => {
    setTargetAccountId(accountId);
    setFeedback(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !targetAccountId) return;
    try {
      const content = await file.text();
      const res = onImportWgFile(targetAccountId, file.name, content);
      setFeedback({
        accountId: targetAccountId,
        type: res.ok ? 'ok' : 'err',
        text: res.ok ? t.wgSavedOk : res.error || t.wgInvalidFile,
      });
    } catch {
      setFeedback({ accountId: targetAccountId, type: 'err', text: t.wgInvalidFile });
    }
  };

  return (
    <div dir={dir} className="flex flex-col gap-4 px-4 pt-3 pb-28">
      <input
        ref={fileInputRef}
        type="file"
        accept=".conf,text/plain"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      <header>
        <h1 className="text-[22px] font-bold tracking-[-0.025em] text-white">{t.navShield}</h1>
        <p className="text-[12px] text-white/45">{t.shieldTitle}</p>
      </header>

      {/* Compact glowing Hero Shield Card */}
      <section className="relative flex items-center gap-3.5 overflow-hidden rounded-[26px] border border-white/10 bg-gradient-to-br from-[#131C24] to-[#0C1016] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
        <span
          className={`inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border backdrop-blur-xl ${
            hasError
              ? 'border-rose-400/40 bg-rose-500/15 text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.3)]'
              : armedCount > 0
                ? 'border-emerald-400/45 bg-emerald-500/18 text-emerald-300 shadow-[0_0_26px_rgba(16,185,129,0.35)]'
                : 'border-white/15 bg-white/[0.06] text-white/55'
          }`}
        >
          {hasError ? (
            <ShieldAlert className="h-7 w-7" />
          ) : armedCount > 0 ? (
            <ShieldCheck className="h-7 w-7" />
          ) : (
            <Shield className="h-7 w-7" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-bold text-white">
            {armedCount > 0 ? t.shieldHeroOn(armedCount) : t.shieldHeroOff}
          </h2>
          <p className="mt-0.5 text-[11.5px] leading-snug text-white/52">
            {t.shieldHeroSubtitle}
          </p>
        </div>
      </section>

      {/* Per-account 3-mode Tunnel Cards */}
      {accounts.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-white/45">{t.emptyTitle}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {accounts.map((acc) => {
            const { tunnel } = acc;
            const isErr = tunnel.enabled && viewStates[acc.id]?.status === 'error';
            const rowMsg = feedback?.accountId === acc.id ? feedback : null;

            return (
              <div
                key={acc.id}
                className={`rounded-[24px] border p-4 transition-colors ${
                  isErr
                    ? 'border-rose-400/35 bg-[#1B1216]'
                    : tunnel.enabled
                      ? 'border-emerald-400/25 bg-gradient-to-b from-[#111C1B] to-[#0D1218]'
                      : 'border-white/10 bg-[#10151E]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      style={{ backgroundColor: acc.color }}
                      className="h-3 w-3 shrink-0 rounded-full"
                    />
                    <span className="truncate text-[14.5px] font-semibold text-white">
                      {acc.name}
                    </span>
                  </div>

                  <GlassSwitch
                    checked={tunnel.enabled}
                    onChange={(enabled) => onUpdateTunnel(acc.id, { enabled })}
                    accent="emerald"
                    ariaLabel={`${t.tunnelToggleLabel}: ${acc.name}`}
                    size="sm"
                  />
                </div>

                {/* 3-mode protocol selector: WireGuard | SSH | SSL/TLS */}
                <div className="mt-3">
                  <LiquidSegmentedControl<TunnelMode>
                    layoutId={`tunnel-mode-${acc.id}`}
                    value={tunnel.mode}
                    onChange={(mode) => onUpdateTunnel(acc.id, { mode })}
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

                {/* Mode-specific fields */}
                {tunnel.mode === 'wireguard' && (
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.08] bg-black/25 px-3 py-2">
                      <FileKey2 className="h-3.5 w-3.5 shrink-0 text-white/45" />
                      <span
                        dir={tunnel.wgHasConfig ? 'ltr' : dir}
                        className={`truncate text-[11.5px] ${
                          tunnel.wgHasConfig ? 'font-mono text-white/85' : 'text-white/38'
                        }`}
                      >
                        {tunnel.wgHasConfig
                          ? tunnel.wgConfigName || 'wireguard.conf'
                          : t.wgNoFile}
                      </span>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => triggerFilePicker(acc.id)}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-3 text-[11.5px] font-semibold text-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{tunnel.wgHasConfig ? t.wgReplaceConf : t.wgSelectConf}</span>
                    </motion.button>

                    {tunnel.wgHasConfig && (
                      <button
                        type="button"
                        onClick={() => onRemoveWgFile(acc.id)}
                        aria-label={t.wgRemoveConf}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/55 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {tunnel.mode === 'ssh' && (
                  <div className="mt-3 flex flex-col gap-2">
                    <div className="grid grid-cols-[1fr_84px] gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={tunnel.sshHost ?? ''}
                        onChange={(e) => onUpdateTunnel(acc.id, { sshHost: e.target.value })}
                        placeholder="ssh.example.com"
                        aria-label={t.hostLabel}
                        className="h-9 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        inputMode="numeric"
                        value={tunnel.sshPort ?? '22'}
                        onChange={(e) =>
                          onUpdateTunnel(acc.id, { sshPort: e.target.value.replace(/\D/g, '').slice(0, 5) })
                        }
                        placeholder="22"
                        aria-label={t.portLabel}
                        className="h-9 rounded-xl border border-white/10 bg-black/30 px-2.5 text-center font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      dir="ltr"
                      value={tunnel.sshUsername ?? ''}
                      onChange={(e) => onUpdateTunnel(acc.id, { sshUsername: e.target.value })}
                      placeholder={t.usernameLabel}
                      aria-label={t.usernameLabel}
                      className="h-9 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                    />
                    {isNative ? (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="password"
                            dir="ltr"
                            value={sshDrafts[acc.id] ?? ''}
                            onChange={(e) =>
                              setSshDrafts((prev) => ({ ...prev, [acc.id]: e.target.value }))
                            }
                            placeholder={
                              (sshSavedMap[acc.id] ?? nativeHasSshPassword(acc.id))
                                ? t.passwordSaved
                                : t.passwordLabel
                            }
                            aria-label={t.passwordLabel}
                            className="h-9 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-[12px] text-white placeholder:text-white/35 focus:border-emerald-400/50 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const pw = sshDrafts[acc.id] ?? '';
                              if (!pw) return;
                              nativeSaveSshPassword(acc.id, pw);
                              setSshDrafts((prev) => ({ ...prev, [acc.id]: '' }));
                              setSshSavedMap((prev) => ({ ...prev, [acc.id]: true }));
                              setFeedback({ accountId: acc.id, type: 'ok', text: t.passwordSaved });
                            }}
                            className="inline-flex h-9 shrink-0 items-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 text-[11.5px] font-semibold text-emerald-200"
                          >
                            {t.saveEndpoint}
                          </button>
                          {(sshSavedMap[acc.id] ?? nativeHasSshPassword(acc.id)) && (
                            <button
                              type="button"
                              aria-label={t.clearPassword}
                              onClick={() => {
                                nativeClearSshPassword(acc.id);
                                setSshSavedMap((prev) => ({ ...prev, [acc.id]: false }));
                              }}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/55 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-[10.5px] leading-relaxed text-emerald-300/75">
                          {t.sshKeystoreNote}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[10.5px] leading-relaxed text-white/42">
                        {t.sshPasswordNote}
                      </p>
                    )}
                  </div>
                )}

                {tunnel.mode === 'ssl' && (
                  <div className="mt-3 flex flex-col gap-2">
                    <div className="grid grid-cols-[1fr_84px] gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={tunnel.sslHost ?? ''}
                        onChange={(e) => onUpdateTunnel(acc.id, { sslHost: e.target.value })}
                        placeholder="ssl.example.com"
                        aria-label={t.hostLabel}
                        className="h-9 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        inputMode="numeric"
                        value={tunnel.sslPort ?? '443'}
                        onChange={(e) =>
                          onUpdateTunnel(acc.id, { sslPort: e.target.value.replace(/\D/g, '').slice(0, 5) })
                        }
                        placeholder="443"
                        aria-label={t.portLabel}
                        className="h-9 rounded-xl border border-white/10 bg-black/30 px-2.5 text-center font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      dir="ltr"
                      value={tunnel.sslSni ?? ''}
                      onChange={(e) => onUpdateTunnel(acc.id, { sslSni: e.target.value })}
                      placeholder={t.sniLabel}
                      aria-label={t.sniLabel}
                      className="h-9 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-emerald-400/50 focus:outline-none"
                    />
                  </div>
                )}

                {rowMsg && (
                  <p
                    className={`mt-2 text-[11.5px] ${
                      rowMsg.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {rowMsg.text}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
