import { motion } from 'framer-motion';
import {
  ArrowUpCircle,
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  Monitor,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import type { AppLanguage } from '../types/account';
import { LiquidSegmentedControl, MobileBrandLogo } from './MobilePrimitives';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import {
  isNativeAndroid,
  nativeCheckForUpdates,
  nativeDownloadUpdate,
  nativeGetWebViewInfo,
  nativeInstallDownloadedUpdate,
  nativeOpenWebViewPlayStore,
  type NativeUpdateEvent,
} from './nativeBridge';

interface SettingsTabProps {
  language: AppLanguage;
  appVersion: string;
  updateEvent: NativeUpdateEvent;
  onLanguageChange: (lang: AppLanguage) => void;
  onReplaySplash: () => void;
  onSwitchDesktop?: () => void;
}

/**
 * Clean zero-duplication Settings screen:
 * Language · App Version/Updates · Replay Intro · Security Principles · Signature
 */
export function SettingsTab({
  language,
  appVersion,
  updateEvent,
  onLanguageChange,
  onReplaySplash,
  onSwitchDesktop,
}: SettingsTabProps) {
  const t = getMobileStrings(language);
  const dir = getMobileDir(language);
  const isNative = isNativeAndroid();
  const [previewChecked, setPreviewChecked] = useState(false);
  const webViewInfo = isNative ? nativeGetWebViewInfo() : null;
  const isOutdatedWebView = Boolean(webViewInfo && webViewInfo.major > 0 && webViewInfo.major < 115);

  const handleCheck = () => {
    if (isNative) {
      nativeCheckForUpdates();
    } else {
      setPreviewChecked(true);
    }
  };

  const statusText = (() => {
    if (!isNative) {
      return previewChecked ? t.updatesUpToDate : t.updatesBody;
    }
    switch (updateEvent.status) {
      case 'checking':
        return t.checkingUpdates;
      case 'up-to-date':
        return t.updatesUpToDate;
      case 'available':
        return t.updateAvailable(updateEvent.version ?? '');
      case 'downloading':
        return t.downloadingUpdate(updateEvent.progress ?? 0);
      case 'ready':
        return t.updateReady(updateEvent.version ?? '');
      case 'permission-required':
        return t.updatePermissionNeeded;
      case 'error':
        return updateEvent.message ? `${t.updateError} (${updateEvent.message})` : t.updateError;
      default:
        return t.updatesBody;
    }
  })();

  return (
    <div dir={dir} className="flex flex-col gap-4 px-4 pt-3 pb-28">
      <header className="flex items-center justify-between">
        <h1 className="text-[22px] font-bold tracking-[-0.025em] text-white">
          {t.settingsTitle}
        </h1>
        <MobileBrandLogo size={32} />
      </header>

      {/* Language Liquid Glass Switcher */}
      <section className="rounded-[24px] border border-white/10 bg-[#10151E] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="mb-3 flex items-center gap-2 text-[13.5px] font-semibold text-white">
          <Globe className="h-4 w-4 text-[#38BDF8]" />
          <span>{t.languageTitle}</span>
        </div>
        <LiquidSegmentedControl<AppLanguage>
          layoutId="settings-lang-pill"
          value={language}
          onChange={onLanguageChange}
          options={[
            { value: 'ps', label: 'پښتو' },
            { value: 'en', label: 'English' },
          ]}
        />
      </section>

      {/* Version & manual GitHub Releases APK updater */}
      <section className="rounded-[24px] border border-white/10 bg-[#10151E] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-[#38BDF8]">
              <ArrowUpCircle className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-white">{t.updatesTitle}</p>
              <p dir="ltr" className="font-mono text-[11.5px] text-white/45">
                v{appVersion}
              </p>
            </div>
          </div>

          {isNative && updateEvent.status === 'available' ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={nativeDownloadUpdate}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#BEF264] to-[#84CC16] px-3.5 py-2 text-[12px] font-bold text-[#071104]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.downloadUpdate}</span>
            </motion.button>
          ) : isNative &&
            (updateEvent.status === 'ready' || updateEvent.status === 'permission-required') ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={nativeInstallDownloadedUpdate}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400 px-3.5 py-2 text-[12px] font-bold text-[#05140d]"
            >
              <span>{t.installUpdate}</span>
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              disabled={
                isNative &&
                (updateEvent.status === 'checking' || updateEvent.status === 'downloading')
              }
              onClick={handleCheck}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-white/[0.14] disabled:opacity-50"
            >
              {isNative &&
                (updateEvent.status === 'checking' || updateEvent.status === 'downloading') && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
              <span>{t.checkUpdates}</span>
            </motion.button>
          )}
        </div>

        {isNative && updateEvent.status === 'downloading' && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-lime-300 transition-all duration-200"
              style={{ width: `${Math.max(4, Math.min(100, updateEvent.progress ?? 0))}%` }}
            />
          </div>
        )}

        <p
          className={`mt-3 text-[12px] leading-relaxed ${
            isNative && updateEvent.status === 'error'
              ? 'text-rose-300'
              : isNative &&
                  (updateEvent.status === 'available' || updateEvent.status === 'ready')
                ? 'text-emerald-300'
                : 'text-white/45'
          }`}
        >
          {statusText}
        </p>
      </section>

      {isOutdatedWebView && webViewInfo && (
        <section className="rounded-[24px] border border-amber-400/35 bg-amber-500/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold text-amber-200">{t.webViewOutdatedTitle}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-amber-100/80">
                {t.webViewOutdatedBody(webViewInfo.major)}
              </p>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={nativeOpenWebViewPlayStore}
              className="shrink-0 rounded-full bg-amber-300 px-3.5 py-2 text-[12px] font-bold text-[#140e02]"
            >
              {t.webViewUpdateBtn}
            </motion.button>
          </div>
        </section>
      )}

      {/* Utility actions */}
      <section className="flex flex-col gap-2 rounded-[24px] border border-white/10 bg-[#10151E] p-3">
        <button
          type="button"
          onClick={onReplaySplash}
          className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-start transition-colors hover:bg-white/[0.06]"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-lime-300" />
          <span>
            <span className="block text-[13px] font-medium text-white">{t.replaySplash}</span>
            <span className="block text-[11px] text-white/42">{t.replaySplashHint}</span>
          </span>
        </button>

        {!isNative && onSwitchDesktop && (
          <button
            type="button"
            onClick={onSwitchDesktop}
            className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-start transition-colors hover:bg-white/[0.06]"
          >
            <Monitor className="h-4 w-4 shrink-0 text-white/55" />
            <span className="text-[13px] font-medium text-white/85">
              {t.switchToDesktopPreview}
            </span>
          </button>
        )}
      </section>

      {/* Security summary */}
      <section className="rounded-[24px] border border-white/10 bg-[#10151E] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="mb-3 flex items-center gap-2 text-[13.5px] font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>{t.privacyTitle}</span>
        </div>
        <ul className="flex flex-col gap-2">
          {t.privacyItems.map((item) => (
            <li key={item} className="flex items-start gap-2 text-[12px] text-white/60">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <p
        dir="ltr"
        className="pt-2 pb-1 text-center text-[11px] font-medium tracking-[0.03em] text-white/40"
      >
        {t.poweredBy}
      </p>
    </div>
  );
}
