import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  session,
  shell,
  WebContentsView,
  type IpcMainInvokeEvent,
} from 'electron';
import { autoUpdater } from 'electron-updater';
import path from 'path';
import {
  clampSidebarWidth,
  getPartitionName,
  getPlatformHomeUrl,
  SIDEBAR_WIDTH,
  TIKTOK_UPLOAD_URL,
  TOPBAR_HEIGHT,
  type AccountViewState,
  type AppSnapshot,
  type CreateAccountInput,
  type DeleteAccountInput,
  type UpdateAccountInput,
  type UpdateState,
} from '../src/types/account';
import { AccountStore, isValidAccountId } from './accountStore';
import { WireGuardManager } from './wireguardManager';

const STATE_CHANGED_CHANNEL = 'muse:state-changed';

let mainWindow: BrowserWindow | null = null;
let accountStore: AccountStore | null = null;
let wgManager: WireGuardManager | null = null;
let overlayOpen = false;
let currentSidebarWidth = SIDEBAR_WIDTH;
let statePushTimer: NodeJS.Timeout | null = null;
let resizeTimer: NodeJS.Timeout | null = null;

/**
 * Tracks live open WebContentsViews and explicit network-unlock flags.
 * ZERO accounts auto-open on launch, and every closed account's partition blocks
 * ALL outbound requests until the user explicitly opens that account.
 */
const accountViews = new Map<string, WebContentsView>();
const accountViewStates = new Map<string, AccountViewState>();
const accountViewBounds = new Map<string, string>();
const accountPopupWindows = new Map<string, Set<BrowserWindow>>();
const unlockedPartitions = new Set<string>();
const guardedSessions = new Set<string>();

let updateState: UpdateState = {
  status: 'idle',
  currentVersion: app.getVersion(),
};

let updaterInitialized = false;

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedPopupUrl(rawUrl: string): boolean {
  if (!rawUrl || rawUrl === 'about:blank') return true;
  try {
    const protocol = new URL(rawUrl).protocol;
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedNavigationUrl(rawUrl: string): boolean {
  if (!rawUrl || rawUrl === 'about:blank') return true;
  return isSafeHttpUrl(rawUrl);
}

function getWindowTitle(language: 'ps' | 'en'): string {
  return language === 'en' ? 'RM Multi Accounts' : 'RM Multi Accounts — جلا حسابونه';
}

function getDefaultViewState(accountId: string): AccountViewState {
  const account = accountStore?.getAccount(accountId);
  return {
    accountId,
    isOpen: false,
    isLoading: false,
    canGoBack: false,
    canGoForward: false,
    title: '',
    url: getPlatformHomeUrl(account?.platform),
    error: null,
    wgStatus: 'off',
    wgError: null,
  };
}

function getViewState(accountId: string): AccountViewState {
  const existing = accountViewStates.get(accountId);
  if (existing) return existing;
  const initial = getDefaultViewState(accountId);
  accountViewStates.set(accountId, initial);
  return initial;
}

function buildSnapshot(): AppSnapshot {
  if (!accountStore) {
    return {
      accounts: [],
      activeAccountId: null,
      sidebarCollapsed: false,
      sidebarWidth: currentSidebarWidth,
      language: 'ps',
      viewStates: {},
      updateState: { ...updateState },
      isElectron: true,
      appVersion: app.getVersion(),
    };
  }
  const data = accountStore.getData();
  const viewStates: Record<string, AccountViewState> = {};
  for (const account of data.accounts) {
    viewStates[account.id] = { ...getViewState(account.id) };
  }
  return {
    accounts: data.accounts,
    activeAccountId: data.activeAccountId,
    sidebarCollapsed: data.sidebarCollapsed,
    sidebarWidth: currentSidebarWidth,
    language: data.language,
    viewStates,
    updateState: { ...updateState },
    isElectron: true,
    appVersion: app.getVersion(),
  };
}

function pushState(immediate = false): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (immediate) {
    if (statePushTimer) {
      clearTimeout(statePushTimer);
      statePushTimer = null;
    }
    mainWindow.webContents.send(STATE_CHANGED_CHANNEL, buildSnapshot());
    return;
  }
  if (statePushTimer) return;
  statePushTimer = setTimeout(() => {
    statePushTimer = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(STATE_CHANGED_CHANNEL, buildSnapshot());
    }
  }, 80);
}

function assertAuthorizedSender(event: IpcMainInvokeEvent): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    throw new Error('Window is not available');
  }
  if (event.sender !== mainWindow.webContents) {
    throw new Error('Unauthorized IPC sender');
  }
  if (event.senderFrame !== mainWindow.webContents.mainFrame) {
    throw new Error('Unauthorized IPC frame');
  }
}

function computeViewBounds(): Electron.Rectangle {
  if (!mainWindow || mainWindow.isDestroyed() || !accountStore) {
    return { x: currentSidebarWidth, y: TOPBAR_HEIGHT, width: 800, height: 600 };
  }
  const { width, height } = mainWindow.getContentBounds();
  const sidebarWidth = accountStore.getData().sidebarCollapsed ? 0 : currentSidebarWidth;
  return {
    x: sidebarWidth,
    y: TOPBAR_HEIGHT,
    width: Math.max(0, width - sidebarWidth),
    height: Math.max(0, height - TOPBAR_HEIGHT),
  };
}

function syncViewVisibilityAndBounds(): void {
  if (!mainWindow || mainWindow.isDestroyed() || !accountStore) return;
  const activeId = accountStore.getData().activeAccountId;
  const bounds = computeViewBounds();
  const boundsKey = `${bounds.x}:${bounds.y}:${bounds.width}:${bounds.height}`;

  for (const [id, view] of accountViews.entries()) {
    const shouldShow = !overlayOpen && id === activeId;
    if (shouldShow) {
      if (accountViewBounds.get(id) !== boundsKey) {
        view.setBounds(bounds);
        accountViewBounds.set(id, boundsKey);
      }
      view.setVisible(true);
    } else {
      view.setVisible(false);
    }
    if (!view.webContents.isDestroyed()) {
      view.webContents.setAudioMuted(!shouldShow);
    }
  }
}

/**
 * Installs a hard network gate and strict privacy defaults on an account session.
 * When the account is closed, ALL outbound requests from this partition are cancelled.
 */
async function configureSessionSecurity(
  accountId: string,
  proxyUrl?: string,
  strictNoBypass = false,
): Promise<Electron.Session> {
  const partition = getPartitionName(accountId);
  const viewSession = session.fromPartition(partition);

  if (!guardedSessions.has(partition)) {
    guardedSessions.add(partition);

    // Block all outbound network traffic whenever this account is NOT explicitly opened.
    viewSession.webRequest.onBeforeRequest((_details, callback) => {
      callback({ cancel: !unlockedPartitions.has(accountId) });
    });

    // Strict permission allowlist: deny camera, mic, geolocation, USB, MIDI, bluetooth, etc.
    viewSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      const allowed = new Set(['fullscreen', 'clipboard-sanitized-write']);
      callback(allowed.has(permission));
    });

    viewSession.setPermissionCheckHandler((_webContents, permission) => {
      const allowed = new Set(['fullscreen', 'clipboard-sanitized-write']);
      return allowed.has(permission);
    });

    // Disable background spellcheck dictionary downloads.
    viewSession.setSpellCheckerEnabled(false);
  }

  // Apply optional user-supplied per-account proxy (or reset to direct/system when empty).
  if (proxyUrl && proxyUrl.trim()) {
    await viewSession.setProxy({
      proxyRules: proxyUrl.trim(),
      proxyBypassRules: strictNoBypass ? '' : '<local>',
    });
  } else {
    await viewSession.setProxy({ mode: 'system' });
  }

  return viewSession;
}

function trackPopupWindow(accountId: string, popup: BrowserWindow): void {
  let set = accountPopupWindows.get(accountId);
  if (!set) {
    set = new Set<BrowserWindow>();
    accountPopupWindows.set(accountId, set);
  }
  set.add(popup);
  popup.on('closed', () => {
    set?.delete(popup);
  });
}

function updateNavFlags(accountId: string, view: WebContentsView): boolean {
  if (view.webContents.isDestroyed()) return false;
  const state = getViewState(accountId);
  const nav = view.webContents.navigationHistory;
  const nextCanGoBack = nav ? nav.canGoBack() : false;
  const nextCanGoForward = nav ? nav.canGoForward() : false;
  const currentUrl = view.webContents.getURL();
  const nextUrl = currentUrl || state.url;
  const title = view.webContents.getTitle();
  const nextTitle = title || state.title;

  const changed =
    state.canGoBack !== nextCanGoBack ||
    state.canGoForward !== nextCanGoForward ||
    state.url !== nextUrl ||
    state.title !== nextTitle;

  if (changed) {
    state.canGoBack = nextCanGoBack;
    state.canGoForward = nextCanGoForward;
    state.url = nextUrl;
    state.title = nextTitle;
  }
  return changed;
}

async function openAccountView(accountId: string): Promise<void> {
  if (!mainWindow || mainWindow.isDestroyed() || !accountStore) return;
  if (accountViews.has(accountId)) {
    syncViewVisibilityAndBounds();
    return;
  }

  const account = accountStore.getAccount(accountId);
  if (!account) return;

  const state = getViewState(accountId);

  // STRICT KILL SWITCH: if WireGuard is enabled for this account, it MUST NOT open or unlock
  // network access until the WireGuard tunnel is verified connected and reachable.
  if (account.wgEnabled) {
    unlockedPartitions.delete(accountId);
    state.isOpen = false;
    state.isLoading = false;
    state.error = null;
    state.wgError = null;

    if (!account.wgHasConfig || !wgManager || !wgManager.hasConfig(accountId)) {
      await configureSessionSecurity(accountId, 'socks5://127.0.0.1:1', true);
      state.wgStatus = 'error';
      state.wgError = 'NO_CONFIG';
      pushState(true);
      return;
    }

    state.wgStatus = 'connecting';
    pushState(true);

    const tunnel = await wgManager.startAndVerify(accountId);
    // Abort silently if user closed the account, deleted it, or toggled Kill Switch off while connecting.
    const latestAccount = accountStore.getAccount(accountId);
    if (!latestAccount || !latestAccount.wgEnabled || state.wgStatus !== 'connecting') {
      wgManager.stopTunnel(accountId);
      if (state.wgStatus === 'connecting') {
        state.wgStatus = 'off';
        state.wgError = null;
        pushState(true);
      }
      return;
    }

    if (!tunnel.ok) {
      // Fail CLOSED: lock partition to a closed loopback port so zero real IP packets can ever leak.
      await configureSessionSecurity(accountId, 'socks5://127.0.0.1:1', true);
      state.isOpen = false;
      state.isLoading = false;
      state.wgStatus = 'error';
      state.wgError = tunnel.errorCode;
      pushState(true);
      return;
    }

    // Tunnel verified healthy! Force ALL traffic for this account strictly through loopback SOCKS5 (no bypass).
    await configureSessionSecurity(accountId, tunnel.proxyUrl, true);
    state.wgStatus = 'connected';
    state.wgError = null;
  } else {
    wgManager?.stopTunnel(accountId);
    await configureSessionSecurity(accountId, account.proxyUrl, false);
    state.wgStatus = 'off';
    state.wgError = null;
  }

  unlockedPartitions.add(accountId);

  const partition = getPartitionName(accountId);

  // Intentionally no preload script, no executeJavaScript, no password or DOM reading.
  const view = new WebContentsView({
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      navigateOnDragDrop: false,
      spellcheck: false,
      backgroundThrottling: true,
    },
  });

  view.setBackgroundColor('#0F1419');
  const wc = view.webContents;

  // Prevent WebRTC from leaking local/public IP addresses outside any configured proxy.
  wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');

  state.isOpen = true;
  state.isLoading = true;
  state.error = null;

  // Helper creating consistent hardened popup options bound to this account's isolated partition.
  const buildPopupHandler =
    () =>
    ({ url }: { url: string }): Electron.WindowOpenHandlerResponse => {
      // Allow about:blank / empty URL so OAuth connectors (window.open('about:blank') followed by
      // async redirect to Google/Notion/Outlook/etc.) work cleanly inside the isolated account session.
      if (isAllowedPopupUrl(url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 540,
            height: 700,
            autoHideMenuBar: true,
            parent: mainWindow ?? undefined,
            backgroundColor: '#0F1419',
            title: 'RM Multi Accounts',
            webPreferences: {
              partition,
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false,
              spellcheck: false,
            },
          },
        };
      }
      return { action: 'deny' };
    };

  const attachPopupGuards = (popupWindow: BrowserWindow): void => {
    popupWindow.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    trackPopupWindow(accountId, popupWindow);
    popupWindow.webContents.setWindowOpenHandler(buildPopupHandler());
    popupWindow.webContents.on('did-create-window', attachPopupGuards);
    popupWindow.webContents.on('will-navigate', (event, targetUrl) => {
      if (!isAllowedNavigationUrl(targetUrl)) {
        event.preventDefault();
      }
    });
    if (!popupWindow.isDestroyed()) {
      popupWindow.focus();
    }
  };

  wc.setWindowOpenHandler(buildPopupHandler());
  wc.on('did-create-window', attachPopupGuards);

  wc.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedNavigationUrl(targetUrl)) {
      event.preventDefault();
    }
  });

  wc.on('did-start-loading', () => {
    const current = getViewState(accountId);
    current.isLoading = true;
    current.error = null;
    pushState();
  });

  wc.on('did-stop-loading', () => {
    const current = getViewState(accountId);
    current.isLoading = false;
    updateNavFlags(accountId, view);
    pushState();
  });

  wc.on('did-navigate', () => {
    if (updateNavFlags(accountId, view)) {
      pushState();
    }
  });

  wc.on('did-navigate-in-page', () => {
    if (updateNavFlags(accountId, view)) {
      pushState();
    }
  });

  wc.on('page-title-updated', (_event, title) => {
    const current = getViewState(accountId);
    if (current.title !== title) {
      current.title = title;
      pushState();
    }
  });

  wc.on('did-fail-load', (_event, errorCode, errorDescription, _validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    const current = getViewState(accountId);
    current.isLoading = false;
    current.error = errorDescription || `Error (${errorCode})`;
    pushState(true);
  });

  accountViews.set(accountId, view);
  mainWindow.contentView.addChildView(view);
  const initialBounds = computeViewBounds();
  view.setBounds(initialBounds);
  accountViewBounds.set(
    accountId,
    `${initialBounds.x}:${initialBounds.y}:${initialBounds.width}:${initialBounds.height}`,
  );
  const isVisible = !overlayOpen && accountStore.getData().activeAccountId === accountId;
  view.setVisible(isVisible);
  wc.setAudioMuted(!isVisible);

  void wc.loadURL(getPlatformHomeUrl(account.platform));
}

/**
 * Closes an account's WebContentsView, drops all active sockets/connections, and locks its partition
 * against any further outbound requests — while preserving saved cookies & login session on disk.
 */
async function closeAccountView(
  accountId: string,
  clearData = false,
  preserveWgError?: { status: 'error'; error: string },
): Promise<void> {
  unlockedPartitions.delete(accountId);
  wgManager?.stopTunnel(accountId);

  const popups = accountPopupWindows.get(accountId);
  if (popups) {
    for (const popup of popups) {
      if (!popup.isDestroyed()) {
        popup.destroy();
      }
    }
    accountPopupWindows.delete(accountId);
  }

  const view = accountViews.get(accountId);
  if (view) {
    accountViews.delete(accountId);
    accountViewBounds.delete(accountId);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.contentView.removeChildView(view);
    }
    if (!view.webContents.isDestroyed()) {
      view.webContents.close({ waitForBeforeUnload: false });
    }
  }

  const partition = getPartitionName(accountId);
  const viewSession = session.fromPartition(partition);
  try {
    await viewSession.closeAllConnections();
  } catch {
    // Ignore closeAllConnections errors on idle sessions.
  }

  if (clearData) {
    wgManager?.deleteConfig(accountId);
    await viewSession.clearStorageData();
    await viewSession.clearCache();
    accountViewStates.delete(accountId);
  } else {
    const prev = getViewState(accountId);
    accountViewStates.set(accountId, {
      ...prev,
      isOpen: false,
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      error: null,
      wgStatus: preserveWgError ? preserveWgError.status : 'off',
      wgError: preserveWgError ? preserveWgError.error : null,
    });
  }
}

async function closeAllAccountViews(): Promise<void> {
  const ids = Array.from(new Set([...accountViews.keys(), ...unlockedPartitions.values()]));
  await Promise.all(ids.map((id) => closeAccountView(id, false)));
  syncViewVisibilityAndBounds();
}

/**
 * Manual-only updater setup: NEVER checks the network on startup!
 * Only hits GitHub Releases when the user explicitly clicks "Check for Updates".
 */
function ensureUpdaterInitialized(): void {
  if (updaterInitialized) return;
  updaterInitialized = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    updateState = { status: 'checking', currentVersion: app.getVersion() };
    pushState(true);
  });

  autoUpdater.on('update-available', (info) => {
    updateState = {
      status: 'available',
      currentVersion: app.getVersion(),
      latestVersion: info.version,
    };
    pushState(true);
  });

  autoUpdater.on('update-not-available', (info) => {
    updateState = {
      status: 'up-to-date',
      currentVersion: app.getVersion(),
      latestVersion: info.version,
    };
    pushState(true);
  });

  autoUpdater.on('download-progress', (progress) => {
    updateState = {
      ...updateState,
      status: 'downloading',
      percent: Math.round(progress.percent),
    };
    pushState();
  });

  autoUpdater.on('update-downloaded', (info) => {
    updateState = {
      status: 'downloaded',
      currentVersion: app.getVersion(),
      latestVersion: info.version,
      percent: 100,
    };
    pushState(true);
  });

  autoUpdater.on('error', (err) => {
    updateState = {
      status: 'error',
      currentVersion: app.getVersion(),
      error: err instanceof Error ? err.message : String(err),
    };
    pushState(true);
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('muse:get-state', (event) => {
    assertAuthorizedSender(event);
    return buildSnapshot();
  });

  ipcMain.handle('muse:create-account', async (event, input: CreateAccountInput) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const account = accountStore.createAccount(
      input?.name,
      input?.color,
      input?.proxyUrl,
      input?.wgEnabled,
      input?.platform,
    );
    await configureSessionSecurity(
      account.id,
      account.wgEnabled ? 'socks5://127.0.0.1:1' : account.proxyUrl,
      Boolean(account.wgEnabled),
    );
    // Keep newly created accounts closed until user clicks Open (zero surprise connections).
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:rename-account', async (event, input: UpdateAccountInput) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const previous = isValidAccountId(input?.id) ? accountStore.getAccount(input.id) : undefined;
    const updated = accountStore.renameAccount(
      input?.id,
      input?.name,
      input?.color,
      input?.proxyUrl,
      input?.wgEnabled,
    );
    const wgChanged = Boolean(previous?.wgEnabled) !== Boolean(updated.wgEnabled);
    if (wgChanged && accountViews.has(updated.id)) {
      await closeAccountView(updated.id, false);
    }
    if (!updated.wgEnabled) {
      await configureSessionSecurity(updated.id, updated.proxyUrl, false);
    } else if (!accountViews.has(updated.id)) {
      await configureSessionSecurity(updated.id, 'socks5://127.0.0.1:1', true);
    }
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:delete-account', async (event, input: DeleteAccountInput) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const { deleted } = accountStore.deleteAccount(input?.id);
    wgManager?.deleteConfig(deleted.id);
    await closeAccountView(deleted.id, Boolean(input?.clearData));
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:import-wg-config', async (event, accountId: unknown) => {
    assertAuthorizedSender(event);
    if (!accountStore || !wgManager || !mainWindow || mainWindow.isDestroyed()) {
      return { ok: false, error: 'Unavailable', snapshot: buildSnapshot() };
    }
    if (!isValidAccountId(accountId) || !accountStore.getAccount(accountId)) {
      return { ok: false, error: 'Invalid account', snapshot: buildSnapshot() };
    }

    const prevOverlay = overlayOpen;
    overlayOpen = true;
    syncViewVisibilityAndBounds();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select WireGuard Configuration (.conf)',
      properties: ['openFile'],
      filters: [{ name: 'WireGuard Config', extensions: ['conf'] }],
    });
    overlayOpen = prevOverlay;
    syncViewVisibilityAndBounds();

    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, canceled: true, snapshot: buildSnapshot() };
    }

    const saved = wgManager.saveConfig(accountId, result.filePaths[0]);
    if (!saved.ok) {
      return { ok: false, error: saved.error, snapshot: buildSnapshot() };
    }

    accountStore.setWgConfig(accountId, saved.fileName);
    // Close live view so the next Open cleanly connects through the newly selected .conf file.
    if (accountViews.has(accountId)) {
      await closeAccountView(accountId, false);
    } else {
      wgManager.stopTunnel(accountId);
      const state = getViewState(accountId);
      state.wgStatus = 'off';
      state.wgError = null;
    }
    await configureSessionSecurity(accountId, 'socks5://127.0.0.1:1', true);
    const snapshot = buildSnapshot();
    pushState(true);
    return { ok: true, fileName: saved.fileName, snapshot };
  });

  ipcMain.handle('muse:remove-wg-config', async (event, accountId: unknown) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    if (!isValidAccountId(accountId) || !accountStore.getAccount(accountId)) {
      return buildSnapshot();
    }
    const account = accountStore.clearWgConfig(accountId);
    wgManager?.deleteConfig(accountId);
    if (account.wgEnabled) {
      await closeAccountView(accountId, false, { status: 'error', error: 'NO_CONFIG' });
      await configureSessionSecurity(accountId, 'socks5://127.0.0.1:1', true);
    } else {
      const state = getViewState(accountId);
      state.wgStatus = 'off';
      state.wgError = null;
      await configureSessionSecurity(accountId, account.proxyUrl, false);
    }
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle(
    'muse:toggle-wg-enabled',
    async (event, payload: { accountId?: unknown; enabled?: unknown }) => {
      assertAuthorizedSender(event);
      if (!accountStore) throw new Error('Store unavailable');
      if (!isValidAccountId(payload?.accountId) || !accountStore.getAccount(payload.accountId)) {
        return buildSnapshot();
      }
      const enabled = Boolean(payload.enabled);
      const updated = accountStore.setWgEnabled(payload.accountId, enabled);

      // Immediately close any live session when Kill Switch state changes so there is zero silent leak.
      if (accountViews.has(updated.id)) {
        await closeAccountView(updated.id, false);
      } else {
        wgManager?.stopTunnel(updated.id);
        const state = getViewState(updated.id);
        state.wgStatus = 'off';
        state.wgError = null;
      }

      if (enabled) {
        await configureSessionSecurity(updated.id, 'socks5://127.0.0.1:1', true);
      } else {
        await configureSessionSecurity(updated.id, updated.proxyUrl, false);
      }

      syncViewVisibilityAndBounds();
      const snapshot = buildSnapshot();
      pushState(true);
      return snapshot;
    },
  );

  ipcMain.handle('muse:select-account', (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    accountStore.selectAccount(id);
    // Selecting an account never opens it or connects to the internet if it is currently closed.
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:open-account', async (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const account = accountStore.selectAccount(id);
    await openAccountView(account.id);
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:close-account', async (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!isValidAccountId(id)) return buildSnapshot();
    await closeAccountView(id, false);
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:open-all-accounts', async (event) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const accounts = accountStore.getData().accounts;
    if (accounts.length === 0) return buildSnapshot();
    if (!accountStore.getData().activeAccountId) {
      accountStore.selectAccount(accounts[0].id);
    }
    for (const account of accounts) {
      await openAccountView(account.id);
    }
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:close-all-accounts', async (event) => {
    assertAuthorizedSender(event);
    await closeAllAccountViews();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:set-sidebar-collapsed', (event, collapsed: unknown) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    accountStore.setSidebarCollapsed(Boolean(collapsed));
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:set-sidebar-width', (event, payload: { width?: unknown; persist?: unknown }) => {
    assertAuthorizedSender(event);
    const nextWidth = clampSidebarWidth(payload?.width);
    currentSidebarWidth = nextWidth;
    syncViewVisibilityAndBounds();
    if (payload?.persist && accountStore) {
      accountStore.setSidebarWidth(nextWidth);
    }
  });

  ipcMain.handle('muse:set-language', (event, language: unknown) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const nextLang = accountStore.setLanguage(language);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(getWindowTitle(nextLang));
    }
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:set-overlay-open', (event, open: unknown) => {
    assertAuthorizedSender(event);
    overlayOpen = Boolean(open);
    syncViewVisibilityAndBounds();
  });

  ipcMain.handle('muse:view-back', (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!isValidAccountId(id)) return;
    const view = accountViews.get(id);
    if (view && !view.webContents.isDestroyed() && view.webContents.navigationHistory.canGoBack()) {
      view.webContents.navigationHistory.goBack();
    }
  });

  ipcMain.handle('muse:view-forward', (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!isValidAccountId(id)) return;
    const view = accountViews.get(id);
    if (view && !view.webContents.isDestroyed() && view.webContents.navigationHistory.canGoForward()) {
      view.webContents.navigationHistory.goForward();
    }
  });

  ipcMain.handle('muse:view-reload', (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!isValidAccountId(id)) return;
    const view = accountViews.get(id);
    if (view && !view.webContents.isDestroyed()) {
      const state = getViewState(id);
      state.error = null;
      view.webContents.reload();
    }
  });

  ipcMain.handle('muse:view-home', (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!isValidAccountId(id)) return;
    const view = accountViews.get(id);
    if (view && !view.webContents.isDestroyed()) {
      const account = accountStore?.getAccount(id);
      const state = getViewState(id);
      state.error = null;
      void view.webContents.loadURL(getPlatformHomeUrl(account?.platform));
    }
  });

  ipcMain.handle('muse:view-upload', (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!isValidAccountId(id)) return;
    const view = accountViews.get(id);
    if (view && !view.webContents.isDestroyed()) {
      const state = getViewState(id);
      state.error = null;
      void view.webContents.loadURL(TIKTOK_UPLOAD_URL);
    }
  });

  ipcMain.handle('muse:view-open-external', async (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!isValidAccountId(id)) return;
    const view = accountViews.get(id);
    const account = accountStore?.getAccount(id);
    const fallbackUrl = getPlatformHomeUrl(account?.platform);
    const targetUrl =
      view && !view.webContents.isDestroyed() ? view.webContents.getURL() || fallbackUrl : fallbackUrl;
    if (isSafeHttpUrl(targetUrl)) {
      await shell.openExternal(targetUrl);
    }
  });

  ipcMain.handle('muse:check-updates', async (event) => {
    assertAuthorizedSender(event);
    if (!app.isPackaged) {
      updateState = {
        status: 'unavailable',
        currentVersion: app.getVersion(),
      };
      pushState(true);
      return updateState;
    }
    ensureUpdaterInitialized();
    updateState = { status: 'checking', currentVersion: app.getVersion() };
    pushState(true);
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      updateState = {
        status: 'error',
        currentVersion: app.getVersion(),
        error: err instanceof Error ? err.message : String(err),
      };
      pushState(true);
    }
    return updateState;
  });

  ipcMain.handle('muse:download-update', async (event) => {
    assertAuthorizedSender(event);
    if (!app.isPackaged) return;
    ensureUpdaterInitialized();
    updateState = { ...updateState, status: 'downloading', percent: 0 };
    pushState(true);
    await autoUpdater.downloadUpdate();
  });

  ipcMain.handle('muse:install-update', (event) => {
    assertAuthorizedSender(event);
    if (!app.isPackaged) return;
    autoUpdater.quitAndInstall(false, true);
  });
}

function createMainWindow(): void {
  const iconPath = path.join(__dirname, '../build/icon.ico');
  const initialLang = accountStore?.getData().language ?? 'ps';

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 940,
    minHeight: 620,
    title: getWindowTitle(initialLang),
    backgroundColor: '#0F1419',
    icon: process.platform === 'win32' ? iconPath : undefined,
    autoHideMenuBar: true,
    // Removes the duplicate white native Windows title bar while keeping crisp dark window controls.
    ...(process.platform === 'win32'
      ? {
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: {
            color: '#151B23',
            symbolColor: '#E6EDF3',
            height: TOPBAR_HEIGHT,
          },
        }
      : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
    },
  });

  Menu.setApplicationMenu(null);

  // Prevent the shell UI itself from making external HTTP/HTTPS requests on startup or navigating away.
  mainWindow.webContents.session.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url;
    const isLocalFile = url.startsWith('file://');
    const isDataOrBlob = url.startsWith('data:') || url.startsWith('blob:');
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    const isDevServer = Boolean(devUrl && url.startsWith(devUrl));
    callback({ cancel: !(isLocalFile || isDataOrBlob || isDevServer) });
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    const allowedDev = Boolean(devUrl && url.startsWith(devUrl));
    const allowedFile = url.startsWith('file://');
    if (!allowedDev && !allowedFile) {
      event.preventDefault();
    }
  });

  const repositionNow = (): void => {
    if (resizeTimer) {
      clearTimeout(resizeTimer);
      resizeTimer = null;
    }
    syncViewVisibilityAndBounds();
  };

  const repositionThrottled = (): void => {
    if (resizeTimer) return;
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      syncViewVisibilityAndBounds();
    }, 32);
  };

  mainWindow.on('resize', repositionThrottled);
  mainWindow.on('maximize', repositionNow);
  mainWindow.on('unmaximize', repositionNow);
  mainWindow.on('enter-full-screen', repositionNow);
  mainWindow.on('leave-full-screen', repositionNow);

  mainWindow.on('closed', () => {
    if (resizeTimer) {
      clearTimeout(resizeTimer);
      resizeTimer = null;
    }
    if (statePushTimer) {
      clearTimeout(statePushTimer);
      statePushTimer = null;
    }
    for (const [id, view] of accountViews.entries()) {
      unlockedPartitions.delete(id);
      if (!view.webContents.isDestroyed()) {
        view.webContents.close({ waitForBeforeUnload: false });
      }
      accountViews.delete(id);
    }
    accountViewBounds.clear();
    for (const popups of accountPopupWindows.values()) {
      for (const popup of popups) {
        if (!popup.isDestroyed()) {
          popup.destroy();
        }
      }
    }
    accountPopupWindows.clear();
    mainWindow = null;
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl && isSafeHttpUrl(devServerUrl)) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.once('did-finish-load', () => {
    // Intentionally do NOT open any account or make any network call on startup.
    pushState(true);
  });
}

// Disable background networking, DNS prefetch, and component updates at the Chromium level.
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('no-pings');

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.rmautomation.musemultipleaccounts');
    const userDataDir = app.getPath('userData');
    accountStore = new AccountStore(userDataDir);
    wgManager = new WireGuardManager(userDataDir, (accountId) => {
      // Unexpected tunnel exit mid-session: immediately trigger fail-closed Kill Switch!
      void (async () => {
        await configureSessionSecurity(accountId, 'socks5://127.0.0.1:1', true);
        await closeAccountView(accountId, false, { status: 'error', error: 'TUNNEL_DROPPED' });
        syncViewVisibilityAndBounds();
        pushState(true);
      })();
    });
    currentSidebarWidth = accountStore.getData().sidebarWidth;
    // Pre-lock every saved account partition before creating any window so zero traffic leaks.
    for (const account of accountStore.getData().accounts) {
      await configureSessionSecurity(
        account.id,
        account.wgEnabled ? 'socks5://127.0.0.1:1' : account.proxyUrl,
        Boolean(account.wgEnabled),
      );
    }
    registerIpcHandlers();
    createMainWindow();
  });

  app.on('before-quit', () => {
    wgManager?.stopAll();
  });

  app.on('window-all-closed', () => {
    wgManager?.stopAll();
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
