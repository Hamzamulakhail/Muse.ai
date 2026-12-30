import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  AppLanguage,
  AppSnapshot,
  CreateAccountInput,
  DeleteAccountInput,
  ImportWgConfigResult,
  MuseManagerAPI,
  UpdateAccountInput,
  UpdateState,
} from '../src/types/account';

const STATE_CHANGED_CHANNEL = 'muse:state-changed';

const api: MuseManagerAPI = {
  getState: (): Promise<AppSnapshot> => ipcRenderer.invoke('muse:get-state'),

  createAccount: (input: CreateAccountInput): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:create-account', input),

  renameAccount: (input: UpdateAccountInput): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:rename-account', input),

  deleteAccount: (input: DeleteAccountInput): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:delete-account', input),

  selectAccount: (id: string): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:select-account', id),

  openAccount: (id: string): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:open-account', id),

  closeAccount: (id: string): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:close-account', id),

  openAllAccounts: (): Promise<AppSnapshot> => ipcRenderer.invoke('muse:open-all-accounts'),

  closeAllAccounts: (): Promise<AppSnapshot> => ipcRenderer.invoke('muse:close-all-accounts'),

  importWgConfig: (accountId: string): Promise<ImportWgConfigResult> =>
    ipcRenderer.invoke('muse:import-wg-config', accountId),

  removeWgConfig: (accountId: string): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:remove-wg-config', accountId),

  toggleWgEnabled: (accountId: string, enabled: boolean): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:toggle-wg-enabled', { accountId, enabled }),

  setSidebarCollapsed: (collapsed: boolean): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:set-sidebar-collapsed', collapsed),

  setSidebarWidth: (width: number, persist = true): Promise<void> =>
    ipcRenderer.invoke('muse:set-sidebar-width', { width, persist }),

  setLanguage: (language: AppLanguage): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:set-language', language),

  setOverlayOpen: (open: boolean): Promise<void> =>
    ipcRenderer.invoke('muse:set-overlay-open', open),

  goBack: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-back', id),

  goForward: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-forward', id),

  reload: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-reload', id),

  goHome: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-home', id),

  openUpload: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-upload', id),

  openExternal: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-open-external', id),

  checkForUpdates: (): Promise<UpdateState> => ipcRenderer.invoke('muse:check-updates'),

  downloadUpdate: (): Promise<void> => ipcRenderer.invoke('muse:download-update'),

  installUpdate: (): Promise<void> => ipcRenderer.invoke('muse:install-update'),

  onStateChanged: (listener: (snapshot: AppSnapshot) => void): (() => void) => {
    const wrapped = (_event: IpcRendererEvent, snapshot: AppSnapshot): void => {
      listener(snapshot);
    };
    ipcRenderer.on(STATE_CHANGED_CHANNEL, wrapped);
    return () => {
      ipcRenderer.removeListener(STATE_CHANGED_CHANNEL, wrapped);
    };
  },
};

contextBridge.exposeInMainWorld('museManager', api);
