import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AccountSidebar } from './components/AccountSidebar';
import { DeleteAccountModal } from './components/DeleteAccountModal';
import { EmptyWorkspace } from './components/EmptyWorkspace';
import { TopToolbar } from './components/TopToolbar';
import { UpdateModal } from './components/UpdateModal';
import { createBrowserPreviewAPI } from './lib/browserFallback';
import { getStrings } from './lib/i18n';
import {
  ACCOUNT_COLORS,
  type Account,
  type AppLanguage,
  type AppSnapshot,
  type MuseManagerAPI,
} from './types/account';

type ModalState =
  | { type: 'create' }
  | { type: 'rename'; account: Account }
  | { type: 'delete'; account: Account }
  | { type: 'updates' }
  | null;

const INITIAL_SNAPSHOT: AppSnapshot = {
  accounts: [],
  activeAccountId: null,
  sidebarCollapsed: false,
  language: 'ps',
  viewStates: {},
  updateState: { status: 'idle', currentVersion: '1.1.0' },
  isElectron: false,
  appVersion: '1.1.0',
};

export default function App() {
  const apiRef = useRef<MuseManagerAPI | null>(null);
  if (!apiRef.current) {
    apiRef.current = window.museManager ?? createBrowserPreviewAPI();
  }
  const api = apiRef.current;

  const [snapshot, setSnapshot] = useState<AppSnapshot>(INITIAL_SNAPSHOT);
  const [ready, setReady] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = api.onStateChanged((next) => {
      if (active) {
        setSnapshot(next);
        setReady(true);
      }
    });

    api
      .getState()
      .then((initial) => {
        if (active) {
          setSnapshot(initial);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [api]);

  // Keep HTML lang and document title synced with selected language.
  useEffect(() => {
    const t = getStrings(snapshot.language);
    document.documentElement.lang = snapshot.language;
    document.title = t.windowTitle;
  }, [snapshot.language]);

  // Hide native WebContentsView while any full-window modal is open so the modal is never obscured.
  useEffect(() => {
    void api.setOverlayOpen(modal !== null);
  }, [api, modal]);

  const activeAccount = useMemo(
    () => snapshot.accounts.find((acc) => acc.id === snapshot.activeAccountId) ?? null,
    [snapshot.accounts, snapshot.activeAccountId],
  );

  const activeViewState = activeAccount ? snapshot.viewStates[activeAccount.id] : undefined;

  const handleSelectAccount = useCallback(
    async (id: string) => {
      const next = await api.selectAccount(id);
      setSnapshot(next);
    },
    [api],
  );

  const handleOpenAccount = useCallback(
    async (id: string) => {
      const next = await api.openAccount(id);
      setSnapshot(next);
    },
    [api],
  );

  const handleCloseAccount = useCallback(
    async (id: string) => {
      const next = await api.closeAccount(id);
      setSnapshot(next);
    },
    [api],
  );

  const handleOpenAll = useCallback(async () => {
    const next = await api.openAllAccounts();
    setSnapshot(next);
  }, [api]);

  const handleCloseAll = useCallback(async () => {
    const next = await api.closeAllAccounts();
    setSnapshot(next);
  }, [api]);

  const handleToggleSidebar = useCallback(
    async (collapsed: boolean) => {
      const next = await api.setSidebarCollapsed(collapsed);
      setSnapshot(next);
    },
    [api],
  );

  const handleLanguageChange = useCallback(
    async (language: AppLanguage) => {
      const next = await api.setLanguage(language);
      setSnapshot(next);
    },
    [api],
  );

  const handleCreateAccount = useCallback(
    async (name: string, color: string, proxyUrl: string) => {
      const next = await api.createAccount({ name, color, proxyUrl });
      setSnapshot(next);
    },
    [api],
  );

  const handleUpdateAccount = useCallback(
    async (id: string, name: string, color: string, proxyUrl: string) => {
      const next = await api.renameAccount({ id, name, color, proxyUrl });
      setSnapshot(next);
    },
    [api],
  );

  const handleDeleteAccount = useCallback(
    async (id: string, clearData: boolean) => {
      const next = await api.deleteAccount({ id, clearData });
      setSnapshot(next);
    },
    [api],
  );

  const handleCheckUpdates = useCallback(async () => {
    await api.checkForUpdates();
  }, [api]);

  const handleDownloadUpdate = useCallback(async () => {
    await api.downloadUpdate();
  }, [api]);

  const handleInstallUpdate = useCallback(async () => {
    await api.installUpdate();
  }, [api]);

  // Desktop keyboard shortcuts (Ctrl+N new account, Ctrl+B toggle sidebar, Ctrl+1..9 select account).
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();

      if (key === 'n') {
        event.preventDefault();
        setModal({ type: 'create' });
        return;
      }

      if (key === 'b') {
        event.preventDefault();
        void handleToggleSidebar(!snapshot.sidebarCollapsed);
        return;
      }

      const index = Number.parseInt(key, 10);
      if (!Number.isNaN(index) && index >= 1 && index <= 9) {
        const target = snapshot.accounts[index - 1];
        if (target) {
          event.preventDefault();
          void handleSelectAccount(target.id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [snapshot.accounts, snapshot.sidebarCollapsed, handleSelectAccount, handleToggleSidebar]);

  const nextDefaultColor = ACCOUNT_COLORS[snapshot.accounts.length % ACCOUNT_COLORS.length];

  return (
    /* Outer layout stays LTR so the sidebar is strictly anchored on the LEFT,
       while UI text and direction follow the selected language (Pashto RTL / English LTR). */
    <div dir="ltr" className="flex h-screen w-screen overflow-hidden bg-canvas text-ink-primary">
      {!snapshot.sidebarCollapsed && (
        <AccountSidebar
          language={snapshot.language}
          accounts={snapshot.accounts}
          activeAccountId={snapshot.activeAccountId}
          viewStates={snapshot.viewStates}
          updateState={snapshot.updateState}
          appVersion={snapshot.appVersion}
          onSelect={(id) => void handleSelectAccount(id)}
          onOpenAccount={(id) => void handleOpenAccount(id)}
          onCloseAccount={(id) => void handleCloseAccount(id)}
          onOpenAll={() => void handleOpenAll()}
          onCloseAll={() => void handleCloseAll()}
          onAdd={() => setModal({ type: 'create' })}
          onEdit={(account) => setModal({ type: 'rename', account })}
          onDelete={(account) => setModal({ type: 'delete', account })}
          onCollapse={() => void handleToggleSidebar(true)}
          onLanguageChange={(lang) => void handleLanguageChange(lang)}
          onOpenUpdates={() => {
            setModal({ type: 'updates' });
            if (snapshot.updateState.status === 'idle') {
              void handleCheckUpdates();
            }
          }}
        />
      )}

      <main className="flex min-w-0 flex-1 flex-col bg-canvas">
        <TopToolbar
          language={snapshot.language}
          sidebarCollapsed={snapshot.sidebarCollapsed}
          activeAccount={activeAccount}
          viewState={activeViewState}
          isElectron={snapshot.isElectron}
          onExpandSidebar={() => void handleToggleSidebar(false)}
          onOpenAccount={() => {
            if (activeAccount) void handleOpenAccount(activeAccount.id);
          }}
          onCloseAccount={() => {
            if (activeAccount) void handleCloseAccount(activeAccount.id);
          }}
          onBack={() => {
            if (activeAccount) void api.goBack(activeAccount.id);
          }}
          onForward={() => {
            if (activeAccount) void api.goForward(activeAccount.id);
          }}
          onReload={() => {
            if (activeAccount) void api.reload(activeAccount.id);
          }}
          onHome={() => {
            if (activeAccount) void api.goHome(activeAccount.id);
          }}
          onOpenExternal={() => {
            if (activeAccount) void api.openExternal(activeAccount.id);
          }}
        />

        {ready && (
          <EmptyWorkspace
            language={snapshot.language}
            hasAccounts={snapshot.accounts.length > 0}
            activeAccount={activeAccount}
            viewState={activeViewState}
            isElectron={snapshot.isElectron}
            onAddAccount={() => setModal({ type: 'create' })}
            onOpenAccount={() => {
              if (activeAccount) void handleOpenAccount(activeAccount.id);
            }}
            onReload={() => {
              if (activeAccount) void api.reload(activeAccount.id);
            }}
            onOpenExternal={() => {
              if (activeAccount) void api.openExternal(activeAccount.id);
            }}
          />
        )}
      </main>

      {modal?.type === 'create' && (
        <AccountModal
          language={snapshot.language}
          mode="create"
          initialColor={nextDefaultColor}
          onSubmit={handleCreateAccount}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.type === 'rename' && (
        <AccountModal
          language={snapshot.language}
          mode="rename"
          initialName={modal.account.name}
          initialColor={modal.account.color}
          initialProxyUrl={modal.account.proxyUrl ?? ''}
          onSubmit={(name, color, proxyUrl) =>
            handleUpdateAccount(modal.account.id, name, color, proxyUrl)
          }
          onClose={() => setModal(null)}
        />
      )}

      {modal?.type === 'delete' && (
        <DeleteAccountModal
          language={snapshot.language}
          account={modal.account}
          onConfirm={(clearData) => handleDeleteAccount(modal.account.id, clearData)}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.type === 'updates' && (
        <UpdateModal
          language={snapshot.language}
          updateState={snapshot.updateState}
          onCheck={handleCheckUpdates}
          onDownload={handleDownloadUpdate}
          onInstall={handleInstallUpdate}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
