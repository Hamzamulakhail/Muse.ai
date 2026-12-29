import type { MobileAccount } from './mobileTypes';

export interface NativeUpdateEvent {
  status:
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'ready'
    | 'error'
    | 'permission-required';
  version?: string;
  progress?: number;
  message?: string;
  notes?: string;
}

export interface NativeTunnelEvent {
  accountId: string;
  status: 'off' | 'connecting' | 'connected' | 'error';
  isOpen: boolean;
  errorCode: 'NO_CONFIG' | 'SSH_MISSING_HOST' | 'SSL_MISSING_HOST' | 'FAILED' | null;
  detail?: string;
}

interface MuseAndroidInterface {
  getAppVersion: () => string;
  loadAppState?: () => string;
  saveAppState?: (json: string) => void;
  getWebViewInfo?: () => string;
  openWebViewPlayStore?: () => void;
  hasWireGuardConfig: (accountId: string) => boolean;
  saveWireGuardConfig: (accountId: string, fileName: string, content: string) => string;
  deleteWireGuardConfig: (accountId: string) => void;
  hasSshPassword: (accountId: string) => boolean;
  saveSshPassword: (accountId: string, password: string) => void;
  clearSshPassword: (accountId: string) => void;
  openAccountWorkspace: (accountJson: string, language: string) => void;
  closeAccountWorkspace: (accountId: string) => void;
  stopAllTunnels: () => void;
  deleteAccountData: (accountId: string) => void;
  checkForUpdates: () => void;
  downloadUpdate: () => void;
  installDownloadedUpdate: () => void;
}

declare global {
  interface Window {
    MuseAndroid?: MuseAndroidInterface;
    __museOnTunnelEvent?: (event: NativeTunnelEvent) => void;
    __museOnUpdateEvent?: (event: NativeUpdateEvent) => void;
  }
}

export function isNativeAndroid(): boolean {
  return typeof window !== 'undefined' && typeof window.MuseAndroid !== 'undefined';
}

export function getNativeAppVersion(fallback = '1.3.0'): string {
  if (!isNativeAndroid()) return fallback;
  try {
    return window.MuseAndroid!.getAppVersion() || fallback;
  } catch {
    return fallback;
  }
}

export function nativeSaveWireGuardConfig(
  accountId: string,
  fileName: string,
  content: string,
): { ok: boolean; error?: string } {
  if (!isNativeAndroid()) return { ok: true };
  try {
    const raw = window.MuseAndroid!.saveWireGuardConfig(accountId, fileName, content);
    return JSON.parse(raw) as { ok: boolean; error?: string };
  } catch {
    return { ok: false, error: 'Failed to store WireGuard config.' };
  }
}

export function nativeDeleteWireGuardConfig(accountId: string): void {
  if (!isNativeAndroid()) return;
  try {
    window.MuseAndroid!.deleteWireGuardConfig(accountId);
  } catch {
    // Ignore bridge errors.
  }
}

export function nativeHasSshPassword(accountId: string): boolean {
  if (!isNativeAndroid()) return false;
  try {
    return Boolean(window.MuseAndroid!.hasSshPassword(accountId));
  } catch {
    return false;
  }
}

export function nativeSaveSshPassword(accountId: string, password: string): void {
  if (!isNativeAndroid()) return;
  try {
    window.MuseAndroid!.saveSshPassword(accountId, password);
  } catch {
    // Ignore bridge errors.
  }
}

export function nativeClearSshPassword(accountId: string): void {
  if (!isNativeAndroid()) return;
  try {
    window.MuseAndroid!.clearSshPassword(accountId);
  } catch {
    // Ignore bridge errors.
  }
}

export function nativeOpenAccountWorkspace(account: MobileAccount, language: 'ps' | 'en'): void {
  if (!isNativeAndroid()) return;
  try {
    window.MuseAndroid!.openAccountWorkspace(JSON.stringify(account), language);
  } catch {
    // Handled via tunnel callback.
  }
}

export function nativeCloseAccountWorkspace(accountId: string): void {
  if (!isNativeAndroid()) return;
  try {
    window.MuseAndroid!.closeAccountWorkspace(accountId);
  } catch {
    // Ignore bridge errors.
  }
}

export function nativeStopAllTunnels(): void {
  if (!isNativeAndroid()) return;
  try {
    window.MuseAndroid!.stopAllTunnels();
  } catch {
    // Ignore bridge errors.
  }
}

export function nativeDeleteAccountData(accountId: string): void {
  if (!isNativeAndroid()) return;
  try {
    window.MuseAndroid!.deleteAccountData(accountId);
  } catch {
    // Ignore bridge errors.
  }
}

export function nativeCheckForUpdates(): void {
  if (!isNativeAndroid()) return;
  window.MuseAndroid!.checkForUpdates();
}

export function nativeDownloadUpdate(): void {
  if (!isNativeAndroid()) return;
  window.MuseAndroid!.downloadUpdate();
}

export function nativeInstallDownloadedUpdate(): void {
  if (!isNativeAndroid()) return;
  window.MuseAndroid!.installDownloadedUpdate();
}

export interface NativeWebViewInfo {
  major: number;
  versionName: string;
  packageName: string;
  multiProfile: boolean;
}

export function nativeLoadAppState(): string | null {
  if (!isNativeAndroid() || typeof window.MuseAndroid?.loadAppState !== 'function') return null;
  try {
    const raw = window.MuseAndroid.loadAppState();
    return raw && raw.trim().length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function nativeSaveAppState(json: string): void {
  if (!isNativeAndroid() || typeof window.MuseAndroid?.saveAppState !== 'function') return;
  try {
    window.MuseAndroid.saveAppState(json);
  } catch {
    // Ignore bridge errors.
  }
}

export function nativeGetWebViewInfo(): NativeWebViewInfo | null {
  if (!isNativeAndroid() || typeof window.MuseAndroid?.getWebViewInfo !== 'function') return null;
  try {
    const raw = window.MuseAndroid.getWebViewInfo();
    return JSON.parse(raw) as NativeWebViewInfo;
  } catch {
    return null;
  }
}

export function nativeOpenWebViewPlayStore(): void {
  if (!isNativeAndroid() || typeof window.MuseAndroid?.openWebViewPlayStore !== 'function') return;
  try {
    window.MuseAndroid.openWebViewPlayStore();
  } catch {
    // Ignore bridge errors.
  }
}
