import type { AccountPlatform, AppLanguage } from '../types/account';

export type TunnelMode = 'wireguard' | 'ssh' | 'ssl';
export type SslSubMode = 'ssh-ssl' | 'ssl-proxy';
export type TunnelRuntimeStatus = 'off' | 'connecting' | 'connected' | 'error';

export interface MobileTunnelConfig {
  mode: TunnelMode;
  enabled: boolean;
  /** WireGuard .conf metadata (actual config lives in Android Keystore vault) */
  wgHasConfig?: boolean;
  wgConfigName?: string;
  /** SSH Direct tunnel settings (password lives ONLY in Android Keystore) */
  sshHost?: string;
  sshPort?: string;
  sshUsername?: string;
  sshPayload?: string;
  sshProxyHost?: string;
  sshProxyPort?: string;
  /** SSL/TLS tunnel settings (HTTP Injector style: SSH+SSL/SNI or SSL Proxy) */
  sslSubMode?: SslSubMode;
  sslHost?: string;
  sslPort?: string;
  sslSni?: string;
  sslUsername?: string;
}

export interface MobileAccount {
  id: string;
  name: string;
  color: string;
  platform?: AccountPlatform;
  proxyUrl?: string;
  tunnel: MobileTunnelConfig;
  createdAt: string;
  lastUsedAt: string;
}

export interface MobileViewState {
  accountId: string;
  isOpen: boolean;
  status: TunnelRuntimeStatus;
  errorCode: 'NO_CONFIG' | 'SSH_MISSING_HOST' | 'SSL_MISSING_HOST' | 'FAILED' | null;
}

export interface StoredMobileData {
  accounts: MobileAccount[];
  activeAccountId: string | null;
  language: AppLanguage;
}

export function isTunnelReady(tunnel: MobileTunnelConfig): {
  ok: boolean;
  errorCode: MobileViewState['errorCode'];
} {
  if (!tunnel.enabled) return { ok: true, errorCode: null };
  if (tunnel.mode === 'wireguard') {
    return tunnel.wgHasConfig
      ? { ok: true, errorCode: null }
      : { ok: false, errorCode: 'NO_CONFIG' };
  }
  if (tunnel.mode === 'ssh') {
    return tunnel.sshHost && tunnel.sshHost.trim().length > 0
      ? { ok: true, errorCode: null }
      : { ok: false, errorCode: 'SSH_MISSING_HOST' };
  }
  return tunnel.sslHost && tunnel.sslHost.trim().length > 0
    ? { ok: true, errorCode: null }
    : { ok: false, errorCode: 'SSL_MISSING_HOST' };
}

export function getTunnelBadgeLabel(tunnel: MobileTunnelConfig): string {
  if (tunnel.mode === 'wireguard') return 'WG';
  if (tunnel.mode === 'ssh') return 'SSH';
  return (tunnel.sslSubMode ?? 'ssh-ssl') === 'ssh-ssl' ? 'SSH+SSL' : 'SSL';
}

export function getTunnelSummary(tunnel: MobileTunnelConfig): string {
  if (tunnel.mode === 'wireguard') {
    return tunnel.wgHasConfig ? tunnel.wgConfigName || 'wireguard.conf' : '';
  }
  if (tunnel.mode === 'ssh') {
    const host = (tunnel.sshHost ?? '').trim();
    const port = (tunnel.sshPort ?? '').trim() || '22';
    const user = (tunnel.sshUsername ?? '').trim();
    if (!host) return '';
    return user ? `${user}@${host}:${port}` : `${host}:${port}`;
  }
  const host = (tunnel.sslHost ?? '').trim();
  const port = (tunnel.sslPort ?? '').trim() || '443';
  const sni = (tunnel.sslSni ?? '').trim();
  if (!host) return '';
  return sni ? `${host}:${port} · ${sni}` : `${host}:${port}`;
}
