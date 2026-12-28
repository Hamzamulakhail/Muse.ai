import {
  ChevronDown,
  Eye,
  EyeOff,
  FileKey2,
  Lock,
  Shield,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import type { AppLanguage } from '../types/account';
import { LiquidSegmentedControl } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import type { MobileTunnelConfig, SslSubMode, TunnelMode } from './mobileTypes';
import {
  isNativeAndroid,
  nativeClearSshPassword,
  nativeHasSshPassword,
  nativeSaveSshPassword,
} from './nativeBridge';

interface TunnelConfigFieldsProps {
  layoutPrefix: string;
  accountId?: string;
  language: AppLanguage;
  tunnel: MobileTunnelConfig;
  /** Draft password when creating a new account (or editing inline before save) */
  passwordDraft: string;
  onPasswordDraftChange: (value: string) => void;
  onChange: (patch: Partial<MobileTunnelConfig>) => void;
  onPickWgFile?: () => void;
  onRemoveWgFile?: () => void;
  onPasswordFeedback?: (msg: string) => void;
  showSavePasswordButton?: boolean;
}

/**
 * Reusable HTTP Injector-style tunnel form shared by ShieldTab and AccountSheet:
 * WireGuard (.conf) · SSH (Host/Port/User/Pass + optional Payload/Proxy) ·
 * SSL/TLS (SSH+SSL / SSL Proxy with SNI Bug Host + User/Pass).
 */
export function TunnelConfigFields({
  layoutPrefix,
  accountId,
  language,
  tunnel,
  passwordDraft,
  onPasswordDraftChange,
  onChange,
  onPickWgFile,
  onRemoveWgFile,
  onPasswordFeedback,
  showSavePasswordButton = false,
}: TunnelConfigFieldsProps) {
  const t = getMobileStrings(language);
  const dir = getMobileDir(language);
  const isNative = isNativeAndroid();

  const [showPass, setShowPass] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(tunnel.sshPayload?.trim() || tunnel.sshProxyHost?.trim()),
  );
  const [clearedLocal, setClearedLocal] = useState(false);
  const [savedLocal, setSavedLocal] = useState(false);

  const hasSavedPassword =
    isNative && accountId && !clearedLocal
      ? savedLocal || nativeHasSshPassword(accountId)
      : false;

  const sslSubMode: SslSubMode = tunnel.sslSubMode ?? 'ssh-ssl';

  const handleSavePasswordInline = () => {
    if (!isNative || !accountId || !passwordDraft) return;
    nativeSaveSshPassword(accountId, passwordDraft);
    onPasswordDraftChange('');
    setClearedLocal(false);
    setSavedLocal(true);
    onPasswordFeedback?.(t.passwordSaved);
  };

  const handleClearPassword = () => {
    if (!isNative || !accountId) return;
    nativeClearSshPassword(accountId);
    setSavedLocal(false);
    setClearedLocal(true);
    onPasswordDraftChange('');
  };

  const inputClass =
    'h-10 w-full rounded-xl border border-white/12 bg-black/35 px-3 font-mono text-[12.5px] text-white placeholder:text-white/28 focus:border-emerald-400/60 focus:outline-none';
  const labelClass = 'mb-1 block text-[10.5px] font-medium text-white/55';

  return (
    <div className="flex flex-col gap-3">
      {/* Primary protocol selector: WireGuard | SSH | SSL/TLS */}
      <LiquidSegmentedControl<TunnelMode>
        layoutId={`${layoutPrefix}-mode`}
        value={tunnel.mode}
        onChange={(mode) => onChange({ mode })}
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

      {/* WireGuard (.conf) */}
      {tunnel.mode === 'wireguard' && (
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2.5">
            <FileKey2 className="h-4 w-4 shrink-0 text-white/45" />
            <span
              dir={tunnel.wgHasConfig ? 'ltr' : dir}
              className={`truncate text-[12px] ${
                tunnel.wgHasConfig ? 'font-mono text-white/85' : 'text-white/38'
              }`}
            >
              {tunnel.wgHasConfig ? tunnel.wgConfigName || 'wireguard.conf' : t.wgNoFile}
            </span>
          </div>

          {onPickWgFile && (
            <button
              type="button"
              onClick={onPickWgFile}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.09] px-3 text-[12px] font-semibold text-white active:scale-95"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{tunnel.wgHasConfig ? t.wgReplaceConf : t.wgSelectConf}</span>
            </button>
          )}

          {tunnel.wgHasConfig && onRemoveWgFile && (
            <button
              type="button"
              onClick={onRemoveWgFile}
              aria-label={t.wgRemoveConf}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/55 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* SSH Direct (HTTP Injector style) */}
      {tunnel.mode === 'ssh' && (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-[1fr_84px] gap-2">
            <div>
              <label className={labelClass}>{t.hostLabel}</label>
              <input
                type="text"
                dir="ltr"
                value={tunnel.sshHost ?? ''}
                onChange={(e) => onChange({ sshHost: e.target.value })}
                placeholder="ssh.example.com"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>{t.portLabel}</label>
              <input
                type="text"
                dir="ltr"
                inputMode="numeric"
                value={tunnel.sshPort ?? '22'}
                onChange={(e) =>
                  onChange({ sshPort: e.target.value.replace(/\D/g, '').slice(0, 5) })
                }
                placeholder="22"
                className={`${inputClass} text-center`}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>{t.usernameLabel}</label>
            <input
              type="text"
              dir="ltr"
              value={tunnel.sshUsername ?? ''}
              onChange={(e) => onChange({ sshUsername: e.target.value })}
              placeholder={t.usernamePlaceholder}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>{t.passwordLabel}</label>
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  type={showPass ? 'text' : 'password'}
                  dir="ltr"
                  value={passwordDraft}
                  onChange={(e) => onPasswordDraftChange(e.target.value)}
                  placeholder={hasSavedPassword ? t.passwordSaved : t.passwordPlaceholder}
                  className={`${inputClass} pe-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={t.togglePasswordAria}
                  className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-white/45 hover:text-white"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {showSavePasswordButton && isNative && accountId && (
                <button
                  type="button"
                  disabled={!passwordDraft}
                  onClick={handleSavePasswordInline}
                  className="inline-flex h-10 shrink-0 items-center rounded-xl border border-emerald-400/35 bg-emerald-500/18 px-3 text-[11.5px] font-semibold text-emerald-200 disabled:opacity-40"
                >
                  {t.saveEndpoint}
                </button>
              )}

              {hasSavedPassword && (
                <button
                  type="button"
                  onClick={handleClearPassword}
                  aria-label={t.clearPassword}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/55 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <p className={`mt-1 text-[10.5px] ${isNative ? 'text-emerald-300/75' : 'text-white/42'}`}>
              {isNative ? t.sshKeystoreNote : t.sshPasswordNote}
            </p>
          </div>

          {/* Expandable HTTP Payload & Remote Proxy */}
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[11px] font-medium text-white/60"
          >
            <span>{t.advancedPayload}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
            />
          </button>

          {showAdvanced && (
            <div className="flex flex-col gap-2 rounded-xl border border-white/[0.07] bg-black/20 p-2.5">
              <div className="grid grid-cols-[1fr_84px] gap-2">
                <div>
                  <label className={labelClass}>{t.remoteProxyLabel}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={tunnel.sshProxyHost ?? ''}
                    onChange={(e) => onChange({ sshProxyHost: e.target.value })}
                    placeholder="proxy.example.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>{t.portLabel}</label>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    value={tunnel.sshProxyPort ?? '8080'}
                    onChange={(e) =>
                      onChange({ sshProxyPort: e.target.value.replace(/\D/g, '').slice(0, 5) })
                    }
                    placeholder="8080"
                    className={`${inputClass} text-center`}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>{t.payloadLabel}</label>
                <textarea
                  rows={2}
                  dir="ltr"
                  value={tunnel.sshPayload ?? ''}
                  onChange={(e) => onChange({ sshPayload: e.target.value })}
                  placeholder={t.payloadPlaceholder}
                  className="w-full rounded-xl border border-white/12 bg-black/35 p-2.5 font-mono text-[11px] text-white placeholder:text-white/25 focus:border-emerald-400/60 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* SSL/TLS (HTTP Injector style: SSH + SSL/SNI or SSL Proxy) */}
      {tunnel.mode === 'ssl' && (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/25 p-1">
            {(['ssh-ssl', 'ssl-proxy'] as SslSubMode[]).map((sub) => {
              const active = sslSubMode === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => onChange({ sslSubMode: sub })}
                  className={`rounded-lg py-1.5 text-[11.5px] font-semibold transition-colors ${
                    active
                      ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                      : 'text-white/50 hover:text-white/80'
                  }`}
                >
                  {sub === 'ssh-ssl' ? t.sslModeSshSsl : t.sslModeProxy}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-[1fr_84px] gap-2">
            <div>
              <label className={labelClass}>{t.hostLabel}</label>
              <input
                type="text"
                dir="ltr"
                value={tunnel.sslHost ?? ''}
                onChange={(e) => onChange({ sslHost: e.target.value })}
                placeholder="ssl.example.com"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>{t.portLabel}</label>
              <input
                type="text"
                dir="ltr"
                inputMode="numeric"
                value={tunnel.sslPort ?? '443'}
                onChange={(e) =>
                  onChange({ sslPort: e.target.value.replace(/\D/g, '').slice(0, 5) })
                }
                placeholder="443"
                className={`${inputClass} text-center`}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>{t.sniLabel}</label>
            <input
              type="text"
              dir="ltr"
              value={tunnel.sslSni ?? ''}
              onChange={(e) => onChange({ sslSni: e.target.value })}
              placeholder={t.sniPlaceholder}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>
              {t.usernameLabel}
              {sslSubMode === 'ssl-proxy' ? ` ${t.optionalTag}` : ''}
            </label>
            <input
              type="text"
              dir="ltr"
              value={tunnel.sslUsername ?? ''}
              onChange={(e) => onChange({ sslUsername: e.target.value })}
              placeholder={t.usernamePlaceholder}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>
              {t.passwordLabel}
              {sslSubMode === 'ssl-proxy' ? ` ${t.optionalTag}` : ''}
            </label>
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  type={showPass ? 'text' : 'password'}
                  dir="ltr"
                  value={passwordDraft}
                  onChange={(e) => onPasswordDraftChange(e.target.value)}
                  placeholder={hasSavedPassword ? t.passwordSaved : t.passwordPlaceholder}
                  className={`${inputClass} pe-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={t.togglePasswordAria}
                  className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-white/45 hover:text-white"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {showSavePasswordButton && isNative && accountId && (
                <button
                  type="button"
                  disabled={!passwordDraft}
                  onClick={handleSavePasswordInline}
                  className="inline-flex h-10 shrink-0 items-center rounded-xl border border-emerald-400/35 bg-emerald-500/18 px-3 text-[11.5px] font-semibold text-emerald-200 disabled:opacity-40"
                >
                  {t.saveEndpoint}
                </button>
              )}

              {hasSavedPassword && (
                <button
                  type="button"
                  onClick={handleClearPassword}
                  aria-label={t.clearPassword}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/55 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <p className={`mt-1 text-[10.5px] ${isNative ? 'text-emerald-300/75' : 'text-white/42'}`}>
              {isNative ? t.sshKeystoreNote : t.sshPasswordNote}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
