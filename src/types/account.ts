export const MUSE_HOME_URL = 'https://muse.ai';

export const SIDEBAR_WIDTH = 272;
export const TOPBAR_HEIGHT = 48;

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

export interface Account {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  lastUsedAt: string;
}

export interface AccountViewState {
  accountId: string;
  hasView: boolean;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  title: string;
  url: string;
  error: string | null;
}

export interface AppSnapshot {
  accounts: Account[];
  activeAccountId: string | null;
  sidebarCollapsed: boolean;
  language: AppLanguage;
  viewStates: Record<string, AccountViewState>;
  isElectron: boolean;
  appVersion: string;
}

export interface CreateAccountInput {
  name: string;
  color?: string;
}

export interface RenameAccountInput {
  id: string;
  name: string;
  color?: string;
}

export interface DeleteAccountInput {
  id: string;
  clearData: boolean;
}

export interface MuseManagerAPI {
  getState: () => Promise<AppSnapshot>;
  createAccount: (input: CreateAccountInput) => Promise<AppSnapshot>;
  renameAccount: (input: RenameAccountInput) => Promise<AppSnapshot>;
  deleteAccount: (input: DeleteAccountInput) => Promise<AppSnapshot>;
  selectAccount: (id: string) => Promise<AppSnapshot>;
  setSidebarCollapsed: (collapsed: boolean) => Promise<AppSnapshot>;
  setLanguage: (language: AppLanguage) => Promise<AppSnapshot>;
  setOverlayOpen: (open: boolean) => Promise<void>;
  goBack: (id: string) => Promise<void>;
  goForward: (id: string) => Promise<void>;
  reload: (id: string) => Promise<void>;
  goHome: (id: string) => Promise<void>;
  openExternal: (id: string) => Promise<void>;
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
