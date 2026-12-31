import {
  ACCOUNT_COLORS,
  clampSidebarWidth,
  getPlatformHomeUrl,
  normalizePlatform,
  SIDEBAR_WIDTH,
  type Account,
  type AccountViewState,
  type AppLanguage,
  type AppSnapshot,
  type CreateAccountInput,
  type DeleteAccountInput,
  type MuseManagerAPI,
  type UpdateAccountInput,
  type UpdateState,
} from '../types/account';

const STORAGE_KEY = 'muse-multiple-accounts-preview-v2';

interface PreviewStorage {
  accounts: Account[];
  activeAccountId: string | null;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  language: AppLanguage;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `acc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizePreviewProxy(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const parsed = new URL(trimmed);
  if (!['http:', 'https:', 'socks4:', 'socks5:'].includes(parsed.protocol)) {
    throw new Error('Only http://, https://, socks4://, and socks5:// proxies are supported.');
  }
  const portPart = parsed.port ? `:${parsed.port}` : '';
  return `${parsed.protocol}//${parsed.hostname}${portPart}`;
}

function loadStorage(): PreviewStorage {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        accounts: [],
        activeAccountId: null,
        sidebarCollapsed: false,
        sidebarWidth: SIDEBAR_WIDTH,
        language: 'ps',
      };
    }
    const parsed = JSON.parse(raw) as Partial<PreviewStorage>;
    const accounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
    const validIds = new Set(accounts.map((a) => a.id));
    const activeAccountId =
      parsed.activeAccountId && validIds.has(parsed.activeAccountId)
        ? parsed.activeAccountId
        : (accounts[0]?.id ?? null);
    return {
      accounts,
      activeAccountId,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      sidebarWidth: clampSidebarWidth(parsed.sidebarWidth),
      language: parsed.language === 'en' ? 'en' : 'ps',
    };
  } catch {
    return {
      accounts: [],
      activeAccountId: null,
      sidebarCollapsed: false,
      sidebarWidth: SIDEBAR_WIDTH,
      language: 'ps',
    };
  }
}

function saveStorage(data: PreviewStorage): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in preview mode.
  }
}

/**
 * Browser-only adapter used solely when viewing the UI outside Electron.
 */
export function createBrowserPreviewAPI(): MuseManagerAPI {
  let state = loadStorage();
  const openIds = new Set<string>();
  const listeners = new Set<(snapshot: AppSnapshot) => void>();
  let updateState: UpdateState = { status: 'unavailable', currentVersion: '1.4.1' };

  const buildSnapshot = (): AppSnapshot => {
    const viewStates: Record<string, AccountViewState> = {};
    for (const acc of state.accounts) {
      const platform = normalizePlatform(acc.platform);
      viewStates[acc.id] = {
        accountId: acc.id,
        isOpen: openIds.has(acc.id),
        isLoading: false,
        canGoBack: false,
        canGoForward: false,
        title: platform === 'tiktok' ? 'TikTok' : 'Muse',
        url: getPlatformHomeUrl(platform),
        error: null,
        wgStatus: openIds.has(acc.id) && acc.wgEnabled ? 'connected' : 'off',
        wgError: null,
      };
    }
    return {
      accounts: state.accounts.map((a) => ({ ...a })),
      activeAccountId: state.activeAccountId,
      sidebarCollapsed: state.sidebarCollapsed,
      sidebarWidth: state.sidebarWidth,
      language: state.language,
      viewStates,
      updateState: { ...updateState },
      isElectron: false,
      appVersion: '1.4.1',
    };
  };

  const emit = (): AppSnapshot => {
    saveStorage(state);
    const snap = buildSnapshot();
    listeners.forEach((fn) => fn(snap));
    return snap;
  };

  return {
    getState: async () => buildSnapshot(),

    createAccount: async (input: CreateAccountInput) => {
      const name = input.name.trim();
      if (!name) throw new Error('Please enter an account name.');
      const proxyUrl = sanitizePreviewProxy(input.proxyUrl);
      const now = new Date().toISOString();
      const platform = normalizePlatform(input.platform);
      const account: Account = {
        id: generateId(),
        name: name.slice(0, 60),
        color: input.color ?? ACCOUNT_COLORS[state.accounts.length % ACCOUNT_COLORS.length],
        ...(platform === 'tiktok' ? { platform } : {}),
        ...(proxyUrl ? { proxyUrl } : {}),
        ...(input.wgEnabled ? { wgEnabled: true } : {}),
        createdAt: now,
        lastUsedAt: now,
      };
      state = {
        ...state,
        accounts: [...state.accounts, account],
        activeAccountId: account.id,
      };
      return emit();
    },

    renameAccount: async (input: UpdateAccountInput) => {
      const name = input.name.trim();
      if (!name) throw new Error('Please enter an account name.');
      const proxyUrl =
        input.proxyUrl !== undefined ? sanitizePreviewProxy(input.proxyUrl) : undefined;
      state = {
        ...state,
        accounts: state.accounts.map((acc) => {
          if (acc.id !== input.id) return acc;
          const next: Account = {
            ...acc,
            name: name.slice(0, 60),
            color: input.color ?? acc.color,
          };
          if (proxyUrl !== undefined) {
            if (proxyUrl) next.proxyUrl = proxyUrl;
            else delete next.proxyUrl;
          }
          if (input.wgEnabled !== undefined) {
            if (input.wgEnabled) next.wgEnabled = true;
            else delete next.wgEnabled;
          }
          return next;
        }),
      };
      return emit();
    },

    deleteAccount: async (input: DeleteAccountInput) => {
      const idx = state.accounts.findIndex((a) => a.id === input.id);
      if (idx === -1) return buildSnapshot();
      openIds.delete(input.id);
      const nextAccounts = state.accounts.filter((a) => a.id !== input.id);
      let nextActive = state.activeAccountId;
      if (nextActive === input.id) {
        nextActive = nextAccounts[Math.min(idx, nextAccounts.length - 1)]?.id ?? null;
      }
      state = {
        ...state,
        accounts: nextAccounts,
        activeAccountId: nextActive,
      };
      return emit();
    },

    selectAccount: async (id: string) => {
      if (!state.accounts.some((a) => a.id === id)) return buildSnapshot();
      state = {
        ...state,
        accounts: state.accounts.map((acc) =>
          acc.id === id ? { ...acc, lastUsedAt: new Date().toISOString() } : acc,
        ),
        activeAccountId: id,
      };
      return emit();
    },

    openAccount: async (id: string) => {
      if (!state.accounts.some((a) => a.id === id)) return buildSnapshot();
      openIds.add(id);
      state = {
        ...state,
        activeAccountId: id,
      };
      return emit();
    },

    closeAccount: async (id: string) => {
      openIds.delete(id);
      return emit();
    },

    openAllAccounts: async () => {
      for (const acc of state.accounts) openIds.add(acc.id);
      if (!state.activeAccountId && state.accounts[0]) {
        state = { ...state, activeAccountId: state.accounts[0].id };
      }
      return emit();
    },

    closeAllAccounts: async () => {
      openIds.clear();
      return emit();
    },

    importWgConfig: async (accountId: string) => {
      state = {
        ...state,
        accounts: state.accounts.map((acc) =>
          acc.id === accountId
            ? { ...acc, wgHasConfig: true, wgConfigName: 'demo-us.conf', wgEnabled: true }
            : acc,
        ),
      };
      const snapshot = emit();
      return { ok: true, fileName: 'demo-us.conf', snapshot };
    },

    removeWgConfig: async (accountId: string) => {
      state = {
        ...state,
        accounts: state.accounts.map((acc) => {
          if (acc.id !== accountId) return acc;
          const next = { ...acc };
          delete next.wgHasConfig;
          delete next.wgConfigName;
          return next;
        }),
      };
      return emit();
    },

    toggleWgEnabled: async (accountId: string, enabled: boolean) => {
      openIds.delete(accountId);
      state = {
        ...state,
        accounts: state.accounts.map((acc) => {
          if (acc.id !== accountId) return acc;
          const next = { ...acc };
          if (enabled) next.wgEnabled = true;
          else delete next.wgEnabled;
          return next;
        }),
      };
      return emit();
    },

    setSidebarCollapsed: async (collapsed: boolean) => {
      state = { ...state, sidebarCollapsed: Boolean(collapsed) };
      return emit();
    },

    setSidebarWidth: async (width: number, persist = true) => {
      const clamped = clampSidebarWidth(width);
      state = { ...state, sidebarWidth: clamped };
      if (persist) {
        saveStorage(state);
      }
      const snap = buildSnapshot();
      listeners.forEach((fn) => fn(snap));
    },

    setLanguage: async (language: AppLanguage) => {
      state = { ...state, language: language === 'en' ? 'en' : 'ps' };
      return emit();
    },

    setOverlayOpen: async () => {},
    goBack: async () => {},
    goForward: async () => {},
    reload: async () => {},
    goHome: async () => {},
    openUpload: async () => {},
    openExternal: async () => {},

    checkForUpdates: async () => {
      updateState = { status: 'unavailable', currentVersion: '1.4.1' };
      emit();
      return updateState;
    },
    downloadUpdate: async () => {},
    installUpdate: async () => {},

    onStateChanged: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
