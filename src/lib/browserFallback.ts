import {
  ACCOUNT_COLORS,
  MUSE_HOME_URL,
  type Account,
  type AccountViewState,
  type AppLanguage,
  type AppSnapshot,
  type CreateAccountInput,
  type DeleteAccountInput,
  type MuseManagerAPI,
  type RenameAccountInput,
} from '../types/account';

const STORAGE_KEY = 'muse-accounts-preview-v1';

interface PreviewStorage {
  accounts: Account[];
  activeAccountId: string | null;
  sidebarCollapsed: boolean;
  language: AppLanguage;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `acc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadStorage(): PreviewStorage {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { accounts: [], activeAccountId: null, sidebarCollapsed: false, language: 'ps' };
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
      language: parsed.language === 'en' ? 'en' : 'ps',
    };
  } catch {
    return { accounts: [], activeAccountId: null, sidebarCollapsed: false, language: 'ps' };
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
 * Browser-only adapter used solely when viewing the UI outside Electron (e.g. web preview).
 * Inside the Electron desktop app, window.museManager (backed by real WebContentsView instances)
 * is used exclusively.
 */
export function createBrowserPreviewAPI(): MuseManagerAPI {
  let state = loadStorage();
  const listeners = new Set<(snapshot: AppSnapshot) => void>();

  const buildSnapshot = (): AppSnapshot => {
    const viewStates: Record<string, AccountViewState> = {};
    for (const acc of state.accounts) {
      viewStates[acc.id] = {
        accountId: acc.id,
        hasView: acc.id === state.activeAccountId,
        isLoading: false,
        canGoBack: false,
        canGoForward: false,
        title: 'Muse',
        url: MUSE_HOME_URL,
        error: null,
      };
    }
    return {
      accounts: state.accounts.map((a) => ({ ...a })),
      activeAccountId: state.activeAccountId,
      sidebarCollapsed: state.sidebarCollapsed,
      language: state.language,
      viewStates,
      isElectron: false,
      appVersion: '1.0.0',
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
      if (!name) throw new Error('مهرباني وکړئ د حساب نوم ولیکئ.');
      const now = new Date().toISOString();
      const account: Account = {
        id: generateId(),
        name: name.slice(0, 60),
        color: input.color ?? ACCOUNT_COLORS[state.accounts.length % ACCOUNT_COLORS.length],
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

    renameAccount: async (input: RenameAccountInput) => {
      const name = input.name.trim();
      if (!name) throw new Error('مهرباني وکړئ د حساب نوم ولیکئ.');
      state = {
        ...state,
        accounts: state.accounts.map((acc) =>
          acc.id === input.id
            ? { ...acc, name: name.slice(0, 60), color: input.color ?? acc.color }
            : acc,
        ),
      };
      return emit();
    },

    deleteAccount: async (input: DeleteAccountInput) => {
      const idx = state.accounts.findIndex((a) => a.id === input.id);
      if (idx === -1) return buildSnapshot();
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
      const exists = state.accounts.some((a) => a.id === id);
      if (!exists) return buildSnapshot();
      state = {
        ...state,
        accounts: state.accounts.map((acc) =>
          acc.id === id ? { ...acc, lastUsedAt: new Date().toISOString() } : acc,
        ),
        activeAccountId: id,
      };
      return emit();
    },

    setSidebarCollapsed: async (collapsed: boolean) => {
      state = { ...state, sidebarCollapsed: Boolean(collapsed) };
      return emit();
    },

    setLanguage: async (language: AppLanguage) => {
      state = { ...state, language: language === 'en' ? 'en' : 'ps' };
      return emit();
    },

    setOverlayOpen: async () => {
      // No native WebContentsView in browser preview.
    },

    goBack: async () => {},
    goForward: async () => {},
    reload: async () => {},
    goHome: async () => {},
    openExternal: async () => {
      const anchor = document.createElement('a');
      anchor.href = MUSE_HOME_URL;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    },

    onStateChanged: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
