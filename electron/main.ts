import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  session,
  shell,
  WebContentsView,
  type IpcMainInvokeEvent,
} from 'electron';
import path from 'path';
import {
  getPartitionName,
  MUSE_HOME_URL,
  SIDEBAR_WIDTH,
  TOPBAR_HEIGHT,
  type AccountViewState,
  type AppSnapshot,
  type CreateAccountInput,
  type DeleteAccountInput,
  type RenameAccountInput,
} from '../src/types/account';
import { AccountStore, isValidAccountId } from './accountStore';

const STATE_CHANGED_CHANNEL = 'muse:state-changed';

let mainWindow: BrowserWindow | null = null;
let accountStore: AccountStore | null = null;
let overlayOpen = false;
let statePushTimer: NodeJS.Timeout | null = null;

/**
 * Keeps one live WebContentsView per account in memory so switching accounts
 * only toggles visibility without reloading pages or logging out other sessions.
 */
const accountViews = new Map<string, WebContentsView>();
const accountViewStates = new Map<string, AccountViewState>();
const accountPopupWindows = new Map<string, Set<BrowserWindow>>();

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).protocol === 'https:';
  } catch {
    return false;
  }
}

function getDefaultViewState(accountId: string): AccountViewState {
  return {
    accountId,
    hasView: false,
    isLoading: false,
    canGoBack: false,
    canGoForward: false,
    title: '',
    url: MUSE_HOME_URL,
    error: null,
  };
}

function getViewState(accountId: string): AccountViewState {
  const existing = accountViewStates.get(accountId);
  if (existing) return existing;
  const initial = getDefaultViewState(accountId);
  accountViewStates.set(accountId, initial);
  return initial;
}

function getWindowTitle(language: 'ps' | 'en'): string {
  return language === 'en'
    ? 'Muse Accounts — Multi-Account Manager'
    : 'میوز حسابونه — Muse Multi-Account';
}

function buildSnapshot(): AppSnapshot {
  if (!accountStore) {
    return {
      accounts: [],
      activeAccountId: null,
      sidebarCollapsed: false,
      language: 'ps',
      viewStates: {},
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
    language: data.language,
    viewStates,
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
  }, 40);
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
    return { x: SIDEBAR_WIDTH, y: TOPBAR_HEIGHT, width: 800, height: 600 };
  }
  const { width, height } = mainWindow.getContentBounds();
  const sidebarWidth = accountStore.getData().sidebarCollapsed ? 0 : SIDEBAR_WIDTH;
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

  for (const [id, view] of accountViews.entries()) {
    const shouldShow = !overlayOpen && id === activeId;
    view.setBounds(bounds);
    view.setVisible(shouldShow);
  }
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

function updateNavFlags(accountId: string, view: WebContentsView): void {
  if (view.webContents.isDestroyed()) return;
  const state = getViewState(accountId);
  const nav = view.webContents.navigationHistory;
  state.canGoBack = nav ? nav.canGoBack() : false;
  state.canGoForward = nav ? nav.canGoForward() : false;
  const currentUrl = view.webContents.getURL();
  if (currentUrl) {
    state.url = currentUrl;
  }
  const title = view.webContents.getTitle();
  if (title) {
    state.title = title;
  }
}

function createAccountView(accountId: string): WebContentsView {
  if (!mainWindow || mainWindow.isDestroyed()) {
    throw new Error('Main window not ready');
  }

  const partition = getPartitionName(accountId);
  const viewSession = session.fromPartition(partition);

  // Restrict invasive permission requests while allowing standard clipboard/fullscreen usage.
  viewSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = new Set(['fullscreen', 'clipboard-sanitized-write', 'notifications']);
    callback(allowed.has(permission));
  });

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
      spellcheck: true,
    },
  });

  view.setBackgroundColor('#0F1419');
  const wc = view.webContents;

  const state = getViewState(accountId);
  state.hasView = true;
  state.isLoading = true;
  state.error = null;

  // Keep all HTTPS login/app popups strictly inside this account's isolated Electron partition
  // so sign-in never jumps out to the system browser and sessions stay completely separate.
  wc.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpsUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          parent: mainWindow ?? undefined,
          backgroundColor: '#0F1419',
          webPreferences: {
            partition,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
          },
        },
      };
    }
    return { action: 'deny' };
  });

  wc.on('did-create-window', (popupWindow) => {
    trackPopupWindow(accountId, popupWindow);
    popupWindow.webContents.on('will-navigate', (event, targetUrl) => {
      if (!isSafeHttpUrl(targetUrl)) {
        event.preventDefault();
      }
    });
  });

  wc.on('will-navigate', (event, targetUrl) => {
    if (!isSafeHttpUrl(targetUrl)) {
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
    updateNavFlags(accountId, view);
    pushState();
  });

  wc.on('did-navigate-in-page', () => {
    updateNavFlags(accountId, view);
    pushState();
  });

  wc.on('page-title-updated', (_event, title) => {
    const current = getViewState(accountId);
    current.title = title;
    pushState();
  });

  wc.on('did-fail-load', (_event, errorCode, errorDescription, _validatedURL, isMainFrame) => {
    // Ignore aborted navigations (-3) triggered by redirects or fast reloads.
    if (!isMainFrame || errorCode === -3) return;
    const current = getViewState(accountId);
    current.isLoading = false;
    current.error = errorDescription || `خطا (${errorCode})`;
    pushState(true);
  });

  accountViews.set(accountId, view);
  mainWindow.contentView.addChildView(view);
  view.setBounds(computeViewBounds());
  view.setVisible(false);

  void wc.loadURL(MUSE_HOME_URL);
  return view;
}

function ensureActiveAccountView(): void {
  if (!accountStore) return;
  const activeId = accountStore.getData().activeAccountId;
  if (activeId && !accountViews.has(activeId)) {
    createAccountView(activeId);
  }
  syncViewVisibilityAndBounds();
}

async function destroyAccountView(accountId: string, clearData: boolean): Promise<void> {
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
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.contentView.removeChildView(view);
    }
    if (!view.webContents.isDestroyed()) {
      view.webContents.close({ waitForBeforeUnload: false });
    }
  }

  accountViewStates.delete(accountId);

  if (clearData) {
    const partition = getPartitionName(accountId);
    const viewSession = session.fromPartition(partition);
    await viewSession.clearStorageData();
    await viewSession.clearCache();
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('muse:get-state', (event) => {
    assertAuthorizedSender(event);
    return buildSnapshot();
  });

  ipcMain.handle('muse:create-account', (event, input: CreateAccountInput) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const account = accountStore.createAccount(input?.name, input?.color);
    createAccountView(account.id);
    syncViewVisibilityAndBounds();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:rename-account', (event, input: RenameAccountInput) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    accountStore.renameAccount(input?.id, input?.name, input?.color);
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:delete-account', async (event, input: DeleteAccountInput) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const { deleted } = accountStore.deleteAccount(input?.id);
    await destroyAccountView(deleted.id, Boolean(input?.clearData));
    ensureActiveAccountView();
    const snapshot = buildSnapshot();
    pushState(true);
    return snapshot;
  });

  ipcMain.handle('muse:select-account', (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!accountStore) throw new Error('Store unavailable');
    const account = accountStore.selectAccount(id);
    if (!accountViews.has(account.id)) {
      createAccountView(account.id);
    }
    syncViewVisibilityAndBounds();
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
      const state = getViewState(id);
      state.error = null;
      void view.webContents.loadURL(MUSE_HOME_URL);
    }
  });

  ipcMain.handle('muse:view-open-external', async (event, id: unknown) => {
    assertAuthorizedSender(event);
    if (!isValidAccountId(id)) return;
    const view = accountViews.get(id);
    const targetUrl =
      view && !view.webContents.isDestroyed() ? view.webContents.getURL() || MUSE_HOME_URL : MUSE_HOME_URL;
    if (isSafeHttpUrl(targetUrl)) {
      await shell.openExternal(targetUrl);
    }
  });
}

function createMainWindow(): void {
  const iconPath = path.join(__dirname, '../build/icon.ico');
  const initialLang = accountStore?.getData().language ?? 'ps';

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 600,
    title: getWindowTitle(initialLang),
    backgroundColor: '#0F1419',
    icon: process.platform === 'win32' ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  Menu.setApplicationMenu(null);

  // Prevent the shell UI itself from navigating to external sites or spawning windows.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    const allowedDev = Boolean(devUrl && url.startsWith(devUrl));
    const allowedFile = url.startsWith('file://');
    if (!allowedDev && !allowedFile) {
      event.preventDefault();
    }
  });

  const reposition = (): void => {
    syncViewVisibilityAndBounds();
  };

  mainWindow.on('resize', reposition);
  mainWindow.on('maximize', reposition);
  mainWindow.on('unmaximize', reposition);
  mainWindow.on('enter-full-screen', reposition);
  mainWindow.on('leave-full-screen', reposition);

  mainWindow.on('closed', () => {
    for (const [id, view] of accountViews.entries()) {
      if (!view.webContents.isDestroyed()) {
        view.webContents.close({ waitForBeforeUnload: false });
      }
      accountViews.delete(id);
    }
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
    ensureActiveAccountView();
    pushState(true);
  });
}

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

  app.whenReady().then(() => {
    app.setAppUserModelId('com.museaccounts.manager');
    accountStore = new AccountStore(app.getPath('userData'));
    registerIpcHandlers();
    createMainWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
