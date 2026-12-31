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
  clampSidebarWidth,
  normalizePlatform,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  SIDEBAR_WIDTH,
  type Account,
  type AccountPlatform,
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
  sidebarWidth: SIDEBAR_WIDTH,
  language: 'ps',
  viewStates: {},
  updateState: { status: 'idle', currentVersion: '1.4.1' },
  isElectron: false,
  appVersion: '1.4.1',
};

export default function App() {
  const apiRef = useRef<MuseManagerAPI | null>(null);
  if (!apiRef.current) {
    apiRef.current = window.museManager ?? createBrowserPreviewAPI();
  }
  const api = apiRef.current;

  const [snapshot, setSnapshot] = useState<AppSnapshot>(INITIAL_SNAPSHOT);
  const [sidebarWidth, setSidebarWidth] = useState<number>(SIDEBAR_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const [ready, setReady] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);
  const [platformTab, setPlatformTab] = useState<AccountPlatform>('muse');
  const dragRafRef = useRef<number | null>(null);
  const pendingWidthRef = useRef<number>(SIDEBAR_WIDTH);

  useEffect(() => {
    let active = true;
    const unsubscribe = api.onStateChanged((next) => {
      if (active) {
        setSnapshot(next);
        setSidebarWidth(clampSidebarWidth(next.sidebarWidth));
        setReady(true);
      }
    });

    api
      .getState()
      .then((initial) => {
        if (active) {
          setSnapshot(initial);
          setSidebarWidth(clampSidebarWidth(initial.sidebarWidth));
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
      unsubscribe();
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current);
      }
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
    async (
      name: string,
      color: string,
      proxyUrl: string,
      wgEnabled: boolean,
      platform: AccountPlatform,
    ) => {
      const normalized = normalizePlatform(platform);
      const next = await api.createAccount({
        name,
        color,
        platform: normalized,
        proxyUrl,
        wgEnabled,
      });
      setPlatformTab(normalized);
      setSnapshot(next);
    },
    [api],
  );

  const handleUpdateAccount = useCallback(
    async (id: string, name: string, color: string, proxyUrl: string, wgEnabled: boolean) => {
      const next = await api.renameAccount({ id, name, color, proxyUrl, wgEnabled });
      setSnapshot(next);
    },
    [api],
  );

  const handleToggleWg = useCallback(
    async (id: string, enabled: boolean) => {
      const next = await api.toggleWgEnabled(id, enabled);
      setSnapshot(next);
    },
    [api],
  );

  const handleImportWgConfig = useCallback(
    async (id: string) => {
      const res = await api.importWgConfig(id);
      setSnapshot(res.snapshot);
      return { ok: res.ok, canceled: res.canceled, fileName: res.fileName, error: res.error };
    },
    [api],
  );

  const handleRemoveWgConfig = useCallback(
    async (id: string) => {
      const next = await api.removeWgConfig(id);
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

  const handleResizePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsResizing(true);
      const next = clampSidebarWidth(event.clientX);
      pendingWidthRef.current = next;
      setSidebarWidth(next);
      void api.setSidebarWidth(next, false);
    },
    [api],
  );

  const handleResizePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isResizing) return;
      const next = clampSidebarWidth(event.clientX);
      pendingWidthRef.current = next;
      setSidebarWidth(next);
      if (dragRafRef.current === null) {
        dragRafRef.current = requestAnimationFrame(() => {
          dragRafRef.current = null;
          void api.setSidebarWidth(pendingWidthRef.current, false);
        });
      }
    },
    [api, isResizing],
  );

  const handleResizePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isResizing) return;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
      const finalWidth = clampSidebarWidth(event.clientX);
      setIsResizing(false);
      setSidebarWidth(finalWidth);
      void api.setSidebarWidth(finalWidth, true);
    },
    [api, isResizing],
  );

  const handleResizeReset = useCallback(() => {
    setSidebarWidth(SIDEBAR_WIDTH);
    void api.setSidebarWidth(SIDEBAR_WIDTH, true);
  }, [api]);

  const nextDefaultColor = ACCOUNT_COLORS[snapshot.accounts.length % ACCOUNT_COLORS.length];

  return (
    /* Outer layout stays LTR so the sidebar is strictly anchored on the LEFT,
       while UI text and direction follow the selected language (Pashto RTL / English LTR). */
    <div
      dir="ltr"
      className={`flex h-screen w-screen overflow-hidden bg-canvas text-ink-primary ${
        isResizing ? 'cursor-col-resize select-none' : ''
      }`}
    >
      {!snapshot.sidebarCollapsed && (
        <div className="relative flex h-full shrink-0">
          <AccountSidebar
            language={snapshot.language}
            width={sidebarWidth}
            accounts={snapshot.accounts}
            platformTab={platformTab}
            onPlatformChange={setPlatformTab}
            activeAccountId={snapshot.activeAccountId}
            viewStates={snapshot.viewStates}
            updateState={snapshot.updateState}
            appVersion={snapshot.appVersion}
            onSelect={(id) => void handleSelectAccount(id)}
            onOpenAccount={(id) => void handleOpenAccount(id)}
            onCloseAccount={(id) => void handleCloseAccount(id)}
            onOpenAll={() => void handleOpenAll()}
            onCloseAll={() => void handleCloseAll()}
            onToggleWg={(id, enabled) => void handleToggleWg(id, enabled)}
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

          {/* Draggable vertical divider kept strictly inside sidebar bounds so native WebContentsView never covers it */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={getStrings(snapshot.language).resizeSidebar}
            aria-valuemin={SIDEBAR_MIN_WIDTH}
            aria-valuemax={SIDEBAR_MAX_WIDTH}
            aria-valuenow={sidebarWidth}
            tabIndex={0}
            title={getStrings(snapshot.language).resizeSidebar}
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
            onPointerCancel={handleResizePointerUp}
            onDoubleClick={handleResizeReset}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                const next = clampSidebarWidth(sidebarWidth - 16);
                setSidebarWidth(next);
                void api.setSidebarWidth(next, true);
              } else if (e.key === 'ArrowRight') {
                const next = clampSidebarWidth(sidebarWidth + 16);
                setSidebarWidth(next);
                void api.setSidebarWidth(next, true);
              }
            }}
            className={`app-no-drag absolute top-0 right-0 z-20 h-full w-[6px] cursor-col-resize transition-colors duration-150 focus-visible:bg-accent focus-visible:outline-none ${
              isResizing ? 'bg-accent' : 'hover:bg-accent/70'
            }`}
          />
        </div>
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
          onUpload={() => {
            if (activeAccount) void api.openUpload(activeAccount.id);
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
            onEditAccount={() => {
              if (activeAccount) setModal({ type: 'rename', account: activeAccount });
            }}
            onTurnOffWg={() => {
              if (activeAccount) void handleToggleWg(activeAccount.id, false);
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
          initialPlatform={platformTab}
          onSubmit={handleCreateAccount}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.type === 'rename' && (
        <AccountModal
          language={snapshot.language}
          mode="rename"
          accountId={modal.account.id}
          initialName={modal.account.name}
          initialColor={modal.account.color}
          initialPlatform={normalizePlatform(modal.account.platform)}
          initialProxyUrl={modal.account.proxyUrl ?? ''}
          initialWgEnabled={Boolean(modal.account.wgEnabled)}
          wgConfigName={
            snapshot.accounts.find((a) => a.id === modal.account.id)?.wgConfigName ??
            modal.account.wgConfigName
          }
          wgHasConfig={
            snapshot.accounts.find((a) => a.id === modal.account.id)?.wgHasConfig ??
            modal.account.wgHasConfig
          }
          onImportWgConfig={() => handleImportWgConfig(modal.account.id)}
          onRemoveWgConfig={() => handleRemoveWgConfig(modal.account.id)}
          onSubmit={(name, color, proxyUrl, wgEnabled) =>
            handleUpdateAccount(modal.account.id, name, color, proxyUrl, wgEnabled)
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
