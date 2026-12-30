import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import {
  ACCOUNT_COLORS,
  normalizePlatform,
  type AccountPlatform,
  type AppLanguage,
} from '../types/account';
import { AccountSheet } from './AccountSheet';
import { AccountsTab } from './AccountsTab';
import { HomeTab } from './HomeTab';
import { MobileBottomNav, type MobileTab } from './MobileBottomNav';
import { MobileSplash } from './MobileSplash';
import { getMobileDir, getMobileStrings } from './mobileStrings';
import {
  isTunnelReady,
  type MobileAccount,
  type MobileTunnelConfig,
  type MobileViewState,
  type StoredMobileData,
} from './mobileTypes';
import {
  getNativeAppVersion,
  isNativeAndroid,
  nativeCloseAccountWorkspace,
  nativeDeleteAccountData,
  nativeDeleteWireGuardConfig,
  nativeLoadAppState,
  nativeOpenAccountWorkspace,
  nativeSaveAppState,
  nativeSaveSshPassword,
  nativeSaveWireGuardConfig,
  nativeStopAllTunnels,
  type NativeUpdateEvent,
} from './nativeBridge';
import { SettingsTab } from './SettingsTab';
import { ShieldTab } from './ShieldTab';
import { WorkspaceOverlay } from './WorkspaceOverlay';

const MOBILE_STORAGE_KEY = 'muse-mobile-state-v2';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function validateWgText(raw: string): boolean {
  return (
    raw.trim().length > 0 &&
    /^\s*\[Interface\]\s*$/im.test(raw) &&
    /^\s*PrivateKey\s*=\s*\S+/im.test(raw) &&
    /^\s*\[Peer\]\s*$/im.test(raw) &&
    /^\s*PublicKey\s*=\s*\S+/im.test(raw) &&
    /^\s*Endpoint\s*=\s*\S+/im.test(raw)
  );
}

function loadMobileState(): StoredMobileData {
  try {
    const nativeRaw = nativeLoadAppState();
    const localRaw = window.localStorage.getItem(MOBILE_STORAGE_KEY);
    const raw = nativeRaw ?? localRaw;
    if (!raw) {
      const now = new Date().toISOString();
      return {
        accounts: [
          {
            id: 'demo-main',
            name: 'اصلي حساب',
            color: '#0EA5E9',
            tunnel: {
              mode: 'wireguard',
              enabled: true,
              wgHasConfig: true,
              wgConfigName: 'us-proton.conf',
            },
            createdAt: now,
            lastUsedAt: now,
          },
          {
            id: 'demo-work',
            name: 'کاري حساب',
            color: '#14B8A6',
            tunnel: {
              mode: 'ssh',
              enabled: false,
              sshHost: '',
              sshPort: '22',
              sshUsername: '',
            },
            createdAt: now,
            lastUsedAt: now,
          },
          {
            id: 'demo-ssl',
            name: 'شخصي حساب',
            color: '#6366F1',
            tunnel: {
              mode: 'ssl',
              enabled: false,
              sslHost: '',
              sslPort: '443',
              sslSni: '',
            },
            createdAt: now,
            lastUsedAt: now,
          },
        ],
        activeAccountId: 'demo-main',
        language: 'ps',
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredMobileData>;
    const accounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
    const hydrated: StoredMobileData = {
      accounts,
      activeAccountId: parsed.activeAccountId ?? accounts[0]?.id ?? null,
      language: parsed.language === 'en' ? 'en' : 'ps',
    };
    // One-time migration: lock existing localStorage accounts into durable native SharedPreferences.
    if (!nativeRaw && localRaw) {
      nativeSaveAppState(JSON.stringify(hydrated));
    }
    return hydrated;
  } catch {
    return { accounts: [], activeAccountId: null, language: 'ps' };
  }
}

function saveMobileState(state: StoredMobileData): void {
  const serialized = JSON.stringify(state);
  try {
    nativeSaveAppState(serialized);
  } catch {
    // Ignore native write errors.
  }
  try {
    window.localStorage.setItem(MOBILE_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota issues.
  }
}

export default function MobileApp({ onSwitchDesktop }: { onSwitchDesktop?: () => void }) {
  const [store, setStore] = useState<StoredMobileData>(loadMobileState);
  const [viewStates, setViewStates] = useState<Record<string, MobileViewState>>({});
  const [splashKey, setSplashKey] = useState(1);
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<MobileTab>('home');
  const [platformTab, setPlatformTab] = useState<AccountPlatform>('muse');
  const [quickOpen, setQuickOpen] = useState(false);
  const [workspaceAccountId, setWorkspaceAccountId] = useState<string | null>(null);
  const [sheetState, setSheetState] = useState<
    { mode: 'create' } | { mode: 'edit'; account: MobileAccount } | null
  >(null);
  const [updateEvent, setUpdateEvent] = useState<NativeUpdateEvent>({ status: 'idle' });
  const appVersion = getNativeAppVersion('1.5.0');
  const isNative = isNativeAndroid();

  const dir = getMobileDir(store.language);
  const t = getMobileStrings(store.language);

  useEffect(() => {
    saveMobileState(store);
  }, [store]);

  useEffect(() => {
    document.documentElement.lang = store.language;
    document.title = t.appName;
  }, [store.language, t.appName]);

  useEffect(() => {
    if (!isNative) return;
    window.__museOnTunnelEvent = (event) => {
      setViewStates((prev) => ({
        ...prev,
        [event.accountId]: {
          accountId: event.accountId,
          isOpen: event.isOpen,
          status: event.status,
          errorCode: event.errorCode,
        },
      }));
    };
    window.__museOnUpdateEvent = (event) => {
      setUpdateEvent(event);
    };
    return () => {
      delete window.__museOnTunnelEvent;
      delete window.__museOnUpdateEvent;
    };
  }, [isNative]);

  const patchViewState = useCallback((id: string, patch: Partial<MobileViewState>) => {
    setViewStates((prev) => {
      const base: MobileViewState = prev[id] ?? {
        accountId: id,
        isOpen: false,
        status: 'off',
        errorCode: null,
      };
      return {
        ...prev,
        [id]: { ...base, ...patch },
      };
    });
  }, []);

  /**
   * Starts an account session enforcing the strict Kill Switch across WireGuard, SSH, and SSL.
   * When openOverlayImmediately is true (the single-line Run button), it navigates straight into
   * the workspace without requiring a second click.
   */
  const launchAccount = useCallback(
    (id: string, openOverlayImmediately: boolean) => {
      const account = store.accounts.find((a) => a.id === id);
      if (!account) return;

      setStore((prev) => ({ ...prev, activeAccountId: id }));

      const check = isTunnelReady(account.tunnel);
      if (!check.ok) {
        if (openOverlayImmediately) setWorkspaceAccountId(id);
        patchViewState(id, { isOpen: false, status: 'error', errorCode: check.errorCode });
        return;
      }

      if (isNative) {
        if (openOverlayImmediately) {
          patchViewState(id, {
            isOpen: false,
            status: account.tunnel.enabled ? 'connecting' : 'off',
            errorCode: null,
          });
          nativeOpenAccountWorkspace(account, store.language);
        } else {
          nativeOpenAccountWorkspace(account, store.language);
        }
        return;
      }

      if (openOverlayImmediately) {
        setWorkspaceAccountId(id);
      }

      if (viewStates[id]?.isOpen) {
        return;
      }

      if (account.tunnel.enabled) {
        patchViewState(id, { isOpen: false, status: 'connecting', errorCode: null });
        window.setTimeout(() => {
          patchViewState(id, { isOpen: true, status: 'connected', errorCode: null });
        }, 650);
        return;
      }

      patchViewState(id, { isOpen: true, status: 'off', errorCode: null });
    },
    [store.accounts, store.language, viewStates, patchViewState, isNative],
  );

  const handleCloseAccount = useCallback(
    (id: string) => {
      if (isNative) {
        nativeCloseAccountWorkspace(id);
      }
      patchViewState(id, { isOpen: false, status: 'off', errorCode: null });
    },
    [patchViewState, isNative],
  );

  const handleTogglePower = useCallback(
    (id: string, nextOpen: boolean) => {
      if (nextOpen) {
        launchAccount(id, false);
      } else {
        handleCloseAccount(id);
      }
    },
    [launchAccount, handleCloseAccount],
  );

  const handleOpenAll = useCallback(() => {
    if (isNative) {
      const first = store.accounts[0];
      if (first) launchAccount(first.id, true);
      return;
    }
    store.accounts.forEach((acc) => {
      if (!viewStates[acc.id]?.isOpen) {
        launchAccount(acc.id, false);
      }
    });
  }, [store.accounts, viewStates, launchAccount, isNative]);

  const handleCloseAll = useCallback(() => {
    if (isNative) {
      nativeStopAllTunnels();
    }
    store.accounts.forEach((acc) => handleCloseAccount(acc.id));
  }, [store.accounts, handleCloseAccount, isNative]);

  const handleSaveAccount = useCallback(
    (payload: {
      name: string;
      color: string;
      platform: AccountPlatform;
      tunnel: Partial<MobileTunnelConfig>;
      passwordDraft?: string;
    }) => {
      if (sheetState?.mode === 'edit') {
        const targetId = sheetState.account.id;
        if (isNative && payload.passwordDraft) {
          nativeSaveSshPassword(targetId, payload.passwordDraft);
        }
        setStore((prev) => ({
          ...prev,
          accounts: prev.accounts.map((acc) => {
            if (acc.id !== targetId) return acc;
            const nextTunnel: MobileTunnelConfig = {
              ...acc.tunnel,
              ...payload.tunnel,
            };
            return { ...acc, name: payload.name, color: payload.color, tunnel: nextTunnel };
          }),
        }));
        // Enforce Kill Switch immediately if tunnel config changed while account was open.
        if (viewStates[targetId]?.isOpen) {
          patchViewState(targetId, { isOpen: false, status: 'off', errorCode: null });
        }
        return;
      }

      const now = new Date().toISOString();
      const newId = makeId();
      if (isNative && payload.passwordDraft) {
        nativeSaveSshPassword(newId, payload.passwordDraft);
      }
      const nextPlatform = normalizePlatform(payload.platform);
      const created: MobileAccount = {
        id: newId,
        name: payload.name,
        color: payload.color || ACCOUNT_COLORS[store.accounts.length % ACCOUNT_COLORS.length],
        platform: nextPlatform,
        tunnel: {
          mode: payload.tunnel.mode ?? 'wireguard',
          enabled: Boolean(payload.tunnel.enabled),
          sshHost: payload.tunnel.sshHost ?? '',
          sshPort: payload.tunnel.sshPort ?? '22',
          sshUsername: payload.tunnel.sshUsername ?? '',
          sshPayload: payload.tunnel.sshPayload ?? '',
          sshProxyHost: payload.tunnel.sshProxyHost ?? '',
          sshProxyPort: payload.tunnel.sshProxyPort ?? '8080',
          sslSubMode: payload.tunnel.sslSubMode ?? 'ssh-ssl',
          sslHost: payload.tunnel.sslHost ?? '',
          sslPort: payload.tunnel.sslPort ?? '443',
          sslSni: payload.tunnel.sslSni ?? '',
          sslUsername: payload.tunnel.sslUsername ?? '',
        },
        createdAt: now,
        lastUsedAt: now,
      };
      setPlatformTab(nextPlatform);
      setStore((prev) => ({
        ...prev,
        accounts: [created, ...prev.accounts],
        activeAccountId: created.id,
      }));
    },
    [sheetState, store.accounts.length, viewStates, patchViewState, isNative],
  );

  const handleUpdateTunnel = useCallback(
    (id: string, patch: Partial<MobileTunnelConfig>) => {
      setStore((prev) => ({
        ...prev,
        accounts: prev.accounts.map((acc) =>
          acc.id === id ? { ...acc, tunnel: { ...acc.tunnel, ...patch } } : acc,
        ),
      }));
      // Toggling enabled or switching tunnel protocol closes any active session so zero IP leaks.
      if (patch.enabled !== undefined || patch.mode !== undefined) {
        patchViewState(id, { isOpen: false, status: 'off', errorCode: null });
      }
    },
    [patchViewState],
  );

  const handleImportWgFile = useCallback(
    (id: string, fileName: string, content: string): { ok: boolean; error?: string } => {
      if (!validateWgText(content)) {
        return { ok: false, error: t.wgInvalidFile };
      }
      if (isNative) {
        const saved = nativeSaveWireGuardConfig(id, fileName, content);
        if (!saved.ok) {
          return { ok: false, error: saved.error || t.wgInvalidFile };
        }
      }
      setStore((prev) => ({
        ...prev,
        accounts: prev.accounts.map((acc) =>
          acc.id === id
            ? {
                ...acc,
                tunnel: {
                  ...acc.tunnel,
                  mode: 'wireguard',
                  enabled: true,
                  wgHasConfig: true,
                  wgConfigName: fileName.slice(0, 60),
                },
              }
            : acc,
        ),
      }));
      patchViewState(id, { isOpen: false, status: 'off', errorCode: null });
      return { ok: true };
    },
    [t.wgInvalidFile, patchViewState, isNative],
  );

  const handleRemoveWgFile = useCallback(
    (id: string) => {
      if (isNative) {
        nativeDeleteWireGuardConfig(id);
      }
      const target = store.accounts.find((a) => a.id === id);
      setStore((prev) => ({
        ...prev,
        accounts: prev.accounts.map((acc) =>
          acc.id === id
            ? {
                ...acc,
                tunnel: {
                  ...acc.tunnel,
                  wgHasConfig: false,
                  wgConfigName: undefined,
                },
              }
            : acc,
        ),
      }));
      if (target?.tunnel.enabled && target.tunnel.mode === 'wireguard') {
        patchViewState(id, { isOpen: false, status: 'error', errorCode: 'NO_CONFIG' });
      }
    },
    [store.accounts, patchViewState, isNative],
  );

  const handleDeleteAccount = useCallback(
    (id: string) => {
      if (isNative) {
        nativeDeleteAccountData(id);
      }
      setStore((prev) => {
        const nextAccounts = prev.accounts.filter((a) => a.id !== id);
        return {
          ...prev,
          accounts: nextAccounts,
          activeAccountId:
            prev.activeAccountId === id ? (nextAccounts[0]?.id ?? null) : prev.activeAccountId,
        };
      });
      if (workspaceAccountId === id) setWorkspaceAccountId(null);
    },
    [workspaceAccountId, isNative],
  );

  const editingAccountLive =
    sheetState?.mode === 'edit'
      ? (store.accounts.find((a) => a.id === sheetState.account.id) ?? sheetState.account)
      : undefined;

  const workspaceAccount = workspaceAccountId
    ? (store.accounts.find((a) => a.id === workspaceAccountId) ?? null)
    : null;

  return (
    <div className="flex h-screen w-screen items-center justify-center overflow-hidden bg-[#04060A]">
      <div
        dir={dir}
        className="relative flex h-full w-full flex-col overflow-hidden bg-[#06090D] text-white sm:my-4 sm:h-[min(860px,calc(100vh-32px))] sm:w-[412px] sm:rounded-[44px] sm:border sm:border-white/14 sm:shadow-[0_32px_90px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.04)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-[radial-gradient(ellipse_at_top,rgba(14,165,233,0.12)_0%,transparent_72%)]"
        />

        <main className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain pt-2">
          <AnimatePresence mode="wait">
            {activeTab === 'home' && (
              <motion.div
                key="tab-home"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
              >
                <HomeTab
                  language={store.language}
                  accounts={store.accounts}
                  platformTab={platformTab}
                  onPlatformChange={setPlatformTab}
                  viewStates={viewStates}
                  onRunAccount={(id) => launchAccount(id, true)}
                  onTogglePower={handleTogglePower}
                  onOpenSettings={(account) => setSheetState({ mode: 'edit', account })}
                  onAddAccount={() => setSheetState({ mode: 'create' })}
                  onViewAllAccounts={() => setActiveTab('accounts')}
                />
              </motion.div>
            )}

            {activeTab === 'accounts' && (
              <motion.div
                key="tab-accounts"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
              >
                <AccountsTab
                  language={store.language}
                  accounts={store.accounts}
                  platformTab={platformTab}
                  onPlatformChange={setPlatformTab}
                  viewStates={viewStates}
                  onRunAccount={(id) => launchAccount(id, true)}
                  onTogglePower={handleTogglePower}
                  onOpenSettings={(account) => setSheetState({ mode: 'edit', account })}
                />
              </motion.div>
            )}

            {activeTab === 'shield' && (
              <motion.div
                key="tab-shield"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
              >
                <ShieldTab
                  language={store.language}
                  accounts={store.accounts}
                  viewStates={viewStates}
                  onUpdateTunnel={handleUpdateTunnel}
                  onImportWgFile={handleImportWgFile}
                  onRemoveWgFile={handleRemoveWgFile}
                />
              </motion.div>
            )}

            {activeTab === 'settings' && (
              <motion.div
                key="tab-settings"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
              >
                <SettingsTab
                  language={store.language}
                  appVersion={appVersion}
                  updateEvent={updateEvent}
                  onLanguageChange={(language) => setStore((prev) => ({ ...prev, language }))}
                  onReplaySplash={() => {
                    setSplashKey((k) => k + 1);
                    setShowSplash(true);
                  }}
                  onSwitchDesktop={onSwitchDesktop}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <MobileBottomNav
          language={store.language}
          activeTab={activeTab}
          quickOpen={quickOpen}
          onSelectTab={setActiveTab}
          onToggleQuick={() => setQuickOpen((prev) => !prev)}
          onCloseQuick={() => setQuickOpen(false)}
          onNewAccount={() => setSheetState({ mode: 'create' })}
          onOpenAll={handleOpenAll}
          onCloseAll={handleCloseAll}
        />

        <WorkspaceOverlay
          language={store.language}
          account={workspaceAccount}
          viewState={workspaceAccount ? viewStates[workspaceAccount.id] : undefined}
          onCloseOverlay={() => setWorkspaceAccountId(null)}
          onRunAccount={(id) => launchAccount(id, true)}
          onCloseAccount={handleCloseAccount}
          onEditAccount={(account) => setSheetState({ mode: 'edit', account })}
          onDisableTunnel={(id) => handleUpdateTunnel(id, { enabled: false })}
        />

        <AccountSheet
          key={
            sheetState?.mode === 'edit'
              ? `edit-${sheetState.account.id}`
              : sheetState?.mode === 'create'
                ? `create-${platformTab}`
                : 'closed'
          }
          open={sheetState !== null}
          language={store.language}
          mode={sheetState?.mode ?? 'create'}
          defaultPlatform={platformTab}
          account={editingAccountLive}
          onClose={() => setSheetState(null)}
          onSave={handleSaveAccount}
          onImportWgFile={handleImportWgFile}
          onRemoveWgFile={handleRemoveWgFile}
          onDelete={handleDeleteAccount}
        />

        <AnimatePresence>
          {showSplash && (
            <MobileSplash
              key={splashKey}
              language={store.language}
              onDone={() => setShowSplash(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
