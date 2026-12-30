export const MUSE_HOME_URL = 'https://muse.ai';
export const TIKTOK_HOME_URL = 'https://www.tiktok.com/';
export const TIKTOK_UPLOAD_URL = 'https://www.tiktok.com/tiktokstudio/upload?from=webapp';

export type AccountPlatform = 'muse' | 'tiktok';

export function normalizePlatform(value: unknown): AccountPlatform {
  return value === 'tiktok' ? 'tiktok' : 'muse';
}

export function getPlatformHomeUrl(platform?: AccountPlatform): string {
  return platform === 'tiktok' ? TIKTOK_HOME_URL : MUSE_HOME_URL;
}

export function getPlatformHost(platform?: AccountPlatform): string {
  return platform === 'tiktok' ? 'tiktok.com' : 'muse.ai';
}

export const SIDEBAR_WIDTH = 280;
export const SIDEBAR_MIN_WIDTH = 220;
export const SIDEBAR_MAX_WIDTH = 460;
export const TOPBAR_HEIGHT = 48;

export function clampSidebarWidth(value: unknown): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : SIDEBAR_WIDTH;
  return Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, num));
}

export const ACCOUNT_COLORS = [
  '#0EA5E9', // sky
  '#14B8A6', // teal
  '#22C55E', // green
  '#F59E0B', // amber
  '#F97316', // orange
  '#EC4899', // pink
  '#64748B', // slate
  '#3B82F6', // blue
] as const;

export type AccountColor = (typeof ACCOUNT_COLORS)[number];
export type AppLanguage = 'ps' | 'en';
export type WireGuardStatus = 'off' | 'connecting' | 'connected' | 'error';

export type WireGuardErrorCode =
  | 'NO_CONFIG'
  | 'BINARY_MISSING'
  | 'INVALID_CONFIG'
  | 'START_FAILED'
  | 'TIMEOUT'
  | 'TUNNEL_DROPPED';

export interface Account {
  id: string;
  name: string;
  color: string;
  /** Platform for this isolated account session (defaults to 'muse' for backward compatibility). */
  platform?: AccountPlatform;
  /** Optional user-supplied proxy URL (http://, https://, socks4://, socks5://). Never stores credentials. */
  proxyUrl?: string;
  /** Strict per-account WireGuard kill switch: when true, account CANNOT open unless tunnel is verified connected. */
  wgEnabled?: boolean;
  /** Display filename of the imported WireGuard .conf file (e.g. us-free.conf). */
  wgConfigName?: string;
  /** Whether a validated .conf file is currently stored for this account. */
  wgHasConfig?: boolean;
  createdAt: string;
  lastUsedAt: string;
}

export interface AccountViewState {
  accountId: string;
  isOpen: boolean;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  title: string;
  url: string;
  error: string | null;
  wgStatus?: WireGuardStatus;
  wgError?: WireGuardErrorCode | string | null;
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'unavailable';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion?: string;
  percent?: number;
  error?: string;
}

export interface AppSnapshot {
  accounts: Account[];
  activeAccountId: string | null;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  language: AppLanguage;
  viewStates: Record<string, AccountViewState>;
  updateState: UpdateState;
  isElectron: boolean;
  appVersion: string;
}

export interface CreateAccountInput {
  name: string;
  color?: string;
  platform?: AccountPlatform;
  proxyUrl?: string;
  wgEnabled?: boolean;
}

export interface UpdateAccountInput {
  id: string;
  name: string;
  color?: string;
  proxyUrl?: string;
  wgEnabled?: boolean;
}

export interface DeleteAccountInput {
  id: string;
  clearData: boolean;
}

export interface ImportWgConfigResult {
  ok: boolean;
  canceled?: boolean;
  fileName?: string;
  error?: string;
  snapshot: AppSnapshot;
}

export interface MuseManagerAPI {
  getState: () => Promise<AppSnapshot>;
  createAccount: (input: CreateAccountInput) => Promise<AppSnapshot>;
  renameAccount: (input: UpdateAccountInput) => Promise<AppSnapshot>;
  deleteAccount: (input: DeleteAccountInput) => Promise<AppSnapshot>;
  selectAccount: (id: string) => Promise<AppSnapshot>;
  openAccount: (id: string) => Promise<AppSnapshot>;
  closeAccount: (id: string) => Promise<AppSnapshot>;
  openAllAccounts: () => Promise<AppSnapshot>;
  closeAllAccounts: () => Promise<AppSnapshot>;
  importWgConfig: (accountId: string) => Promise<ImportWgConfigResult>;
  removeWgConfig: (accountId: string) => Promise<AppSnapshot>;
  toggleWgEnabled: (accountId: string, enabled: boolean) => Promise<AppSnapshot>;
  setSidebarCollapsed: (collapsed: boolean) => Promise<AppSnapshot>;
  setSidebarWidth: (width: number, persist?: boolean) => Promise<void>;
  setLanguage: (language: AppLanguage) => Promise<AppSnapshot>;
  setOverlayOpen: (open: boolean) => Promise<void>;
  goBack: (id: string) => Promise<void>;
  goForward: (id: string) => Promise<void>;
  reload: (id: string) => Promise<void>;
  goHome: (id: string) => Promise<void>;
  openUpload: (id: string) => Promise<void>;
  openExternal: (id: string) => Promise<void>;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<void>;
  installUpdate: () => Promise<void>;
  onStateChanged: (listener: (snapshot: AppSnapshot) => void) => () => void;
}

export function getPartitionName(accountId: string): string {
  return `persist:account-${accountId}`;
}

declare global {
  interface Window {
    museManager?: MuseManagerAPI;
  }
}
