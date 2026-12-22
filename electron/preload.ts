import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  AppLanguage,
  AppSnapshot,
  CreateAccountInput,
  DeleteAccountInput,
  MuseManagerAPI,
  RenameAccountInput,
} from '../src/types/account';

const STATE_CHANGED_CHANNEL = 'muse:state-changed';

const api: MuseManagerAPI = {
  getState: (): Promise<AppSnapshot> => ipcRenderer.invoke('muse:get-state'),

  createAccount: (input: CreateAccountInput): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:create-account', input),

  renameAccount: (input: RenameAccountInput): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:rename-account', input),

  deleteAccount: (input: DeleteAccountInput): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:delete-account', input),

  selectAccount: (id: string): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:select-account', id),

  setSidebarCollapsed: (collapsed: boolean): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:set-sidebar-collapsed', collapsed),

  setLanguage: (language: AppLanguage): Promise<AppSnapshot> =>
    ipcRenderer.invoke('muse:set-language', language),

  setOverlayOpen: (open: boolean): Promise<void> =>
    ipcRenderer.invoke('muse:set-overlay-open', open),

  goBack: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-back', id),

  goForward: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-forward', id),

  reload: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-reload', id),

  goHome: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-home', id),

  openExternal: (id: string): Promise<void> => ipcRenderer.invoke('muse:view-open-external', id),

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
