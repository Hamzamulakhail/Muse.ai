import { Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { normalizePlatform, type AppLanguage } from '../types/account';
import { GlassSwitch } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import {
  type MobileAccount,
  type MobileTunnelConfig,
  type MobileViewState,
} from './mobileTypes';
import { TunnelConfigFields } from './TunnelConfigFields';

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
  const [passDrafts, setPassDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{
    accountId: string;
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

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

      {/* Per-account HTTP Injector-style Tunnel Cards */}
      {accounts.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-white/45">{t.emptyTitle}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {accounts.map((acc) => {
            const isErr = acc.tunnel.enabled && viewStates[acc.id]?.status === 'error';
            const rowMsg = feedback?.accountId === acc.id ? feedback : null;

            return (
              <div
                key={acc.id}
                className={`rounded-[24px] border p-4 transition-colors ${
                  isErr
                    ? 'border-rose-400/35 bg-[#1B1216]'
                    : acc.tunnel.enabled
                      ? 'border-emerald-400/25 bg-gradient-to-b from-[#111C1B] to-[#0D1218]'
                      : 'border-white/10 bg-[#10151E]'
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      style={{ backgroundColor: acc.color }}
                      className="h-3 w-3 shrink-0 rounded-full"
                    />
                    <span className="truncate text-[14.5px] font-semibold text-white">
                      {acc.name}
                    </span>
                    <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-white/60">
                      {normalizePlatform(acc.platform) === 'tiktok'
                        ? t.platformTikTok
                        : t.platformMuse}
                    </span>
                  </div>

                  <GlassSwitch
                    checked={acc.tunnel.enabled}
                    onChange={(enabled) => onUpdateTunnel(acc.id, { enabled })}
                    accent="emerald"
                    ariaLabel={`${t.tunnelToggleLabel}: ${acc.name}`}
                    size="sm"
                  />
                </div>

                <TunnelConfigFields
                  layoutPrefix={`shield-${acc.id}`}
                  accountId={acc.id}
                  language={language}
                  tunnel={acc.tunnel}
                  passwordDraft={passDrafts[acc.id] ?? ''}
                  onPasswordDraftChange={(val) =>
                    setPassDrafts((prev) => ({ ...prev, [acc.id]: val }))
                  }
                  onChange={(patch) => onUpdateTunnel(acc.id, patch)}
                  onPickWgFile={() => triggerFilePicker(acc.id)}
                  onRemoveWgFile={() => onRemoveWgFile(acc.id)}
                  onPasswordFeedback={(text) =>
                    setFeedback({ accountId: acc.id, type: 'ok', text })
                  }
                  showSavePasswordButton
                />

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
