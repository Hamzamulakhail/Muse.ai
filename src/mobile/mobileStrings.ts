import type { AppLanguage } from '../types/account';
import type { MobileViewState } from './mobileTypes';

export interface MobileStrings {
  appName: string;
  subtitle: string;

  platformMuse: string;
  platformTikTok: string;
  platformLabel: string;
  uploadVideo: string;

  navHome: string;
  navAccounts: string;
  navShield: string;
  navSettings: string;
  navLabel: string;

  searchPlaceholder: string;
  filterAll: string;
  filterOpen: string;
  filterProtected: string;
  filterClosed: string;

  ringCenterLabel: string;
  statOpen: string;
  statProtected: string;
  statOffline: string;

  liveStatusOnline: (open: number) => string;
  liveStatusIdle: string;
  accountsSection: string;
  viewAll: string;

  run: string;
  view: string;
  connecting: string;
  open: string;
  close: string;

  quickMenuTitle: string;
  actionNewAccount: string;
  actionOpenAll: string;
  actionCloseAll: string;
  actionTunnels: string;

  emptyTitle: string;
  emptyBody: string;
  emptyCta: string;
  noResults: string;

  statusOpen: string;
  statusClosed: string;
  statusError: string;

  shieldTitle: string;
  shieldHeroOn: (count: number) => string;
  shieldHeroOff: string;
  shieldHeroSubtitle: string;
  modeWireGuard: string;
  modeSsh: string;
  modeSsl: string;

  wgSelectConf: string;
  wgReplaceConf: string;
  wgRemoveConf: string;
  wgNoFile: string;
  wgInvalidFile: string;
  wgSavedOk: string;

  hostLabel: string;
  portLabel: string;
  usernameLabel: string;
  usernamePlaceholder: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  passwordSaved: string;
  clearPassword: string;
  togglePasswordAria: string;
  optionalTag: string;
  sniLabel: string;
  sniPlaceholder: string;
  sslModeSshSsl: string;
  sslModeProxy: string;
  advancedPayload: string;
  payloadLabel: string;
  payloadPlaceholder: string;
  remoteProxyLabel: string;
  sshPasswordNote: string;
  sshKeystoreNote: string;
  saveEndpoint: string;
  endpointSaved: string;
  killSwitchError: (code: MobileViewState['errorCode']) => string;

  settingsTitle: string;
  languageTitle: string;
  updatesTitle: string;
  updatesBody: string;
  checkUpdates: string;
  checkingUpdates: string;
  updatesUpToDate: string;
  updateAvailable: (version: string) => string;
  downloadUpdate: string;
  downloadingUpdate: (percent: number) => string;
  installUpdate: string;
  updateReady: (version: string) => string;
  updatePermissionNeeded: string;
  updateError: string;
  replaySplash: string;
  replaySplashHint: string;
  privacyTitle: string;
  privacyItems: string[];
  switchToDesktopPreview: string;
  webViewOutdatedTitle: string;
  webViewOutdatedBody: (major: number) => string;
  webViewUpdateBtn: string;
  poweredBy: string;

  createAccountTitle: string;
  editAccountTitle: string;
  nameLabel: string;
  namePlaceholder: string;
  nameRequired: string;
  colorLabel: string;
  tunnelToggleLabel: string;
  tunnelToggleHint: string;
  save: string;
  add: string;
  cancel: string;
  delete: string;
  confirmDeleteTitle: string;
  confirmDeleteBody: (name: string) => string;
  confirmDeleteYes: string;

  workspaceOfflineTitle: string;
  workspaceOfflineBody: string;
  workspaceConnectingTitle: string;
  workspaceConnectingBody: string;
  workspaceErrorTitle: string;
  workspacePreviewBadge: string;
  workspacePreviewNote: string;
  labelUrl: string;
  labelProfile: string;
  verifiedLabel: string;
  retry: string;
  settings: string;
  turnOffTunnel: string;
  back: string;
}

const ps: MobileStrings = {
  appName: 'RM Multi Accounts',
  subtitle: 'د جلا ناستو خوندي موبایل مدیر',

  platformMuse: 'میوز',
  platformTikTok: 'ټیک ټاک',
  platformLabel: 'پلاتفارم',
  uploadVideo: 'ویډیو اپلوډ',

  navHome: 'کور',
  navAccounts: 'حسابونه',
  navShield: 'تونل',
  navSettings: 'تنظیمات',
  navLabel: 'د موبایل لارښود',

  searchPlaceholder: 'د حساب لټون...',
  filterAll: 'ټول',
  filterOpen: 'خلاص',
  filterProtected: 'خوندي',
  filterClosed: 'بند',

  ringCenterLabel: 'خلاص',
  statOpen: 'خلاص',
  statProtected: 'خوندي',
  statOffline: 'آفلاین',

  liveStatusOnline: (open: number) => `${open} فعاله`,
  liveStatusIdle: 'آفلاین حالت',
  accountsSection: 'ستاسو حسابونه',
  viewAll: 'ټول',

  run: 'پیل',
  view: 'خلاص',
  connecting: 'وصلېږي...',
  open: 'خلاصول',
  close: 'بندول',

  quickMenuTitle: 'چټک کارونه',
  actionNewAccount: 'نوی حساب',
  actionOpenAll: 'ټول خلاص',
  actionCloseAll: 'ټول بند',
  actionTunnels: 'د تونل تنظیم',

  emptyTitle: 'لومړنی حساب جوړ کړئ',
  emptyBody: 'هر اکونټ په خپل جلا سیشن کې آفلاین پاتې کېږي ترڅو یې پیل کړئ.',
  emptyCta: 'نوی حساب',
  noResults: 'کوم حساب ونه موندل شو.',

  statusOpen: 'خلاص',
  statusClosed: 'آفلاین',
  statusError: 'بند شو',

  shieldTitle: 'WireGuard · SSH · SSL',
  shieldHeroOn: (count: number) => `${count} حسابونه خوندي دي`,
  shieldHeroOff: 'سخت قفل (Kill Switch)',
  shieldHeroSubtitle: 'ترڅو چې تونل وصل نشي، اکونټ هیڅکله نه خلاصېږي.',
  modeWireGuard: 'WireGuard',
  modeSsh: 'SSH',
  modeSsl: 'SSL/TLS',

  wgSelectConf: 'د فایل انتخاب',
  wgReplaceConf: 'بدلول',
  wgRemoveConf: 'لرې کول',
  wgNoFile: 'فایل نشته',
  wgInvalidFile: 'سم WireGuard .conf فایل نه دی.',
  wgSavedOk: 'فایل خوندي شو.',

  hostLabel: 'د سرور پته',
  portLabel: 'پورټ',
  usernameLabel: 'کارن نوم',
  usernamePlaceholder: 'د کارن نوم ولیکئ',
  passwordLabel: 'پټنوم',
  passwordPlaceholder: 'پټنوم ولیکئ...',
  passwordSaved: 'پټنوم خوندي دی ✓',
  clearPassword: 'پټنوم لرې کول',
  togglePasswordAria: 'پټنوم ښودل یا پټول',
  optionalTag: '(اختیاري)',
  sniLabel: 'د SNI کوربه پته',
  sniPlaceholder: 'لکه: cdn.example.com',
  sslModeSshSsl: 'SSH + SSL',
  sslModeProxy: 'د SSL پراکسي',
  advancedPayload: 'اضافي پېلوډ / پراکسي (اختیاري)',
  payloadLabel: 'پېلوډ',
  payloadPlaceholder: 'GET / HTTP/1.1[crlf]Host: [host_port][crlf]Upgrade: websocket[crlf][crlf]',
  remoteProxyLabel: 'بهرنی پراکسي',
  sshPasswordNote:
    'پټنوم په دې مخکتنه کې نه خوندي کېږي؛ په اصلي موبایل اپلیکیشن کې په خوندي ډول کوډ شوی ساتل کېږي.',
  sshKeystoreNote: 'پټنوم په خوندي کلیدزې (AES-256) کې کوډ شوی ساتل کېږي.',
  saveEndpoint: 'خوندي کول',
  endpointSaved: 'تنظیمات خوندي شول.',
  killSwitchError: (code) => {
    switch (code) {
      case 'NO_CONFIG':
        return 'د WireGuard فایل (.conf) نشته. فایل ورکړئ یا سخت قفل بند کړئ.';
      case 'SSH_MISSING_HOST':
        return 'د SSH سرور پته نه ده لیکل شوې.';
      case 'SSL_MISSING_HOST':
        return 'د SSL/TLS سرور پته نه ده لیکل شوې.';
      default:
        return 'تونل وصل نه شو — د خوندیتوب لپاره اکونټ بند پاتې شو.';
    }
  },

  settingsTitle: 'تنظیمات',
  languageTitle: 'ژبه',
  updatesTitle: 'د اپلیکیشن نسخه',
  updatesBody: 'اتومات انټرنیټ ته نه وصلېږي؛ یوازې ستاسو په کلیک کتل کېږي.',
  checkUpdates: 'اپډیټ وګوره',
  checkingUpdates: 'کتل کېږي...',
  updatesUpToDate: 'تاسو وروستۍ نسخه کاروئ.',
  updateAvailable: (version: string) => `نوې نسخه (${version}) شته.`,
  downloadUpdate: 'ډاونلوډ',
  downloadingUpdate: (percent: number) => `ډاونلوډ روان دی... ${percent}%`,
  installUpdate: 'انسټال کړئ',
  updateReady: (version: string) => `نسخه ${version} د انسټال لپاره تیاره ده.`,
  updatePermissionNeeded: 'مهرباني وکړئ د انسټال اجازه ورکړئ او بیا هڅه وکړئ.',
  updateError: 'اپډیټ ونه کتل شو. انټرنیټ وګورئ.',
  replaySplash: 'د پیل انیمیشن بیا وګورئ',
  replaySplashHint: 'د خلاصېدو ښکلی حرکت بیا وښایئ',
  privacyTitle: 'د خوندیتوب اصول',
  privacyItems: [
    'هر حساب خپل جلا سیشن او کوکیز لري',
    'د پیل څخه مخکې صفر انټرنیټ لاسرسی',
    'د WireGuard / SSH / SSL سخت قفل',
    'پټنومونه په ساده بڼه نه خوندي کېږي',
  ],
  switchToDesktopPreview: 'د کمپیوټر مخکتنه',
  webViewOutdatedTitle: 'د موبایل براوزر انجن زوړ دی',
  webViewOutdatedBody: (major) =>
    `دا موبایل زوړ System WebView (${major}) لري؛ همدا د سایډبار، رنګونو او سرعت ستونزه جوړوي. له Google Play څخه یې اپډیټ کړئ.`,
  webViewUpdateBtn: 'اپډیټ کړئ',
  poweredBy: 'Powered By Rafiullah Mulakhail',

  createAccountTitle: 'نوی حساب',
  editAccountTitle: 'د حساب تنظیمات',
  nameLabel: 'د حساب نوم',
  namePlaceholder: 'لکه: شخصي، کاري، اصلي...',
  nameRequired: 'مهرباني وکړئ نوم ولیکئ.',
  colorLabel: 'رنګ',
  tunnelToggleLabel: 'سخت قفل (Kill Switch)',
  tunnelToggleHint: 'د انتخاب شوي تونل له وصلېدو پرته به اکونټ خلاص نه شي.',
  save: 'خوندي کول',
  add: 'اضافه کول',
  cancel: 'لغوه',
  delete: 'حذف کول',
  confirmDeleteTitle: 'حساب حذف کړئ؟',
  confirmDeleteBody: (name) => `ایا «${name}» حذف کړئ؟`,
  confirmDeleteYes: 'حذف',

  workspaceOfflineTitle: 'اکونټ بند دی',
  workspaceOfflineBody: 'د پیل وهلو سره به مستقیم وصل شي.',
  workspaceConnectingTitle: 'تونل وصلېږي...',
  workspaceConnectingBody: 'د اتصال تر تایید پورې اکونټ بند پاتې کېږي.',
  workspaceErrorTitle: 'د خوندیتوب لپاره بند شو',
  workspacePreviewBadge: 'د موبایل مخکتنه',
  workspacePreviewNote:
    'په اصلي موبایل اپلیکیشن کې دا اکونټ په خپل جلا پروفایل کې خلاصېږي.',
  labelUrl: 'پته',
  labelProfile: 'پروفایل',
  verifiedLabel: 'تایید شوی',
  retry: 'بیا هڅه',
  settings: 'تنظیمات',
  turnOffTunnel: 'تونل بندول',
  back: 'شاته',
};

const en: MobileStrings = {
  appName: 'RM Multi Accounts',
  subtitle: 'Isolated multi-account manager',

  platformMuse: 'Muse',
  platformTikTok: 'TikTok',
  platformLabel: 'Platform',
  uploadVideo: 'Upload video',

  navHome: 'Home',
  navAccounts: 'Accounts',
  navShield: 'Tunnel',
  navSettings: 'Settings',
  navLabel: 'Mobile navigation',

  searchPlaceholder: 'Search accounts...',
  filterAll: 'All',
  filterOpen: 'Open',
  filterProtected: 'Shielded',
  filterClosed: 'Offline',

  ringCenterLabel: 'Active',
  statOpen: 'Open',
  statProtected: 'Shielded',
  statOffline: 'Offline',

  liveStatusOnline: (open: number) => `${open} live`,
  liveStatusIdle: 'All offline',
  accountsSection: 'Accounts',
  viewAll: 'All',

  run: 'Run',
  view: 'Open',
  connecting: 'Connecting...',
  open: 'Open',
  close: 'Close',

  quickMenuTitle: 'Quick Actions',
  actionNewAccount: 'New',
  actionOpenAll: 'Open all',
  actionCloseAll: 'Close all',
  actionTunnels: 'Tunnels',

  emptyTitle: 'Create your first account',
  emptyBody: 'Each account stays isolated and offline until you tap Run.',
  emptyCta: 'New account',
  noResults: 'No matching accounts.',

  statusOpen: 'Live',
  statusClosed: 'Offline',
  statusError: 'Blocked',

  shieldTitle: 'WireGuard · SSH · SSL',
  shieldHeroOn: (count: number) => `${count} protected`,
  shieldHeroOff: 'Strict Kill Switch',
  shieldHeroSubtitle: 'An account never opens until its active tunnel connects.',
  modeWireGuard: 'WireGuard',
  modeSsh: 'SSH',
  modeSsl: 'SSL/TLS',

  wgSelectConf: 'Import .conf',
  wgReplaceConf: 'Replace',
  wgRemoveConf: 'Remove',
  wgNoFile: 'No file',
  wgInvalidFile: 'Invalid WireGuard .conf file.',
  wgSavedOk: 'Config saved.',

  hostLabel: 'Server Host / IP',
  portLabel: 'Port',
  usernameLabel: 'Username',
  usernamePlaceholder: 'Enter username',
  passwordLabel: 'Password',
  passwordPlaceholder: 'Enter password...',
  passwordSaved: 'Password saved ✓',
  clearPassword: 'Clear password',
  togglePasswordAria: 'Toggle password visibility',
  optionalTag: '(optional)',
  sniLabel: 'SNI / Bug Host',
  sniPlaceholder: 'e.g. cdn.example.com',
  sslModeSshSsl: 'SSH + SSL',
  sslModeProxy: 'SSL Proxy',
  advancedPayload: 'Custom Payload / Proxy (Optional)',
  payloadLabel: 'Payload',
  payloadPlaceholder: 'GET / HTTP/1.1[crlf]Host: [host_port][crlf]Upgrade: websocket[crlf][crlf]',
  remoteProxyLabel: 'Remote Proxy',
  sshPasswordNote:
    'Passwords are never stored in browser preview; native Android uses encrypted Keystore.',
  sshKeystoreNote: 'Encrypted inside Android Keystore (AES-256).',
  saveEndpoint: 'Save',
  endpointSaved: 'Saved.',
  killSwitchError: (code) => {
    switch (code) {
      case 'NO_CONFIG':
        return 'No WireGuard (.conf) attached. Import a file or disable Kill Switch.';
      case 'SSH_MISSING_HOST':
        return 'SSH server host is required before launching.';
      case 'SSL_MISSING_HOST':
        return 'SSL/TLS server host is required before launching.';
      default:
        return 'Tunnel failed — account stayed closed for your safety.';
    }
  },

  settingsTitle: 'Settings',
  languageTitle: 'Language',
  updatesTitle: 'App Version',
  updatesBody: 'Never contacts the internet automatically on startup.',
  checkUpdates: 'Check',
  checkingUpdates: 'Checking...',
  updatesUpToDate: 'You are on the latest version.',
  updateAvailable: (version: string) => `Version ${version} is available.`,
  downloadUpdate: 'Download',
  downloadingUpdate: (percent: number) => `Downloading... ${percent}%`,
  installUpdate: 'Install',
  updateReady: (version: string) => `Version ${version} is ready to install.`,
  updatePermissionNeeded: 'Allow installing unknown apps, then tap Install again.',
  updateError: 'Could not check for updates right now.',
  replaySplash: 'Replay launch intro',
  replaySplashHint: 'Preview the smooth opening animation again',
  privacyTitle: 'Security principles',
  privacyItems: [
    'Separate isolated session per account',
    'Zero network traffic before tapping Run',
    'WireGuard / SSH / SSL fail-closed Kill Switch',
    'No plaintext password storage',
  ],
  switchToDesktopPreview: 'Desktop preview',
  webViewOutdatedTitle: 'Outdated browser engine',
  webViewOutdatedBody: (major) =>
    `This phone uses an old System WebView (${major}), which causes broken sidebars, colors, and slow loading. Update it from Google Play.`,
  webViewUpdateBtn: 'Update',
  poweredBy: 'Powered By Rafiullah Mulakhail',

  createAccountTitle: 'New Account',
  editAccountTitle: 'Account Settings',
  nameLabel: 'Account name',
  namePlaceholder: 'e.g. Personal, Work, Studio...',
  nameRequired: 'Please enter a name.',
  colorLabel: 'Accent',
  tunnelToggleLabel: 'Strict Kill Switch',
  tunnelToggleHint: 'Blocks opening until the chosen WG / SSH / SSL tunnel is connected.',
  save: 'Save',
  add: 'Add',
  cancel: 'Cancel',
  delete: 'Delete',
  confirmDeleteTitle: 'Delete account?',
  confirmDeleteBody: (name) => `Remove "${name}"?`,
  confirmDeleteYes: 'Delete',

  workspaceOfflineTitle: 'Account is offline',
  workspaceOfflineBody: 'Tap Run to launch straight inside its isolated profile.',
  workspaceConnectingTitle: 'Connecting tunnel...',
  workspaceConnectingBody: 'Stays locked offline until handshake is verified.',
  workspaceErrorTitle: 'Blocked by Kill Switch',
  workspacePreviewBadge: 'Mobile UI Preview',
  workspacePreviewNote:
    'On native Android, this account opens directly inside its own isolated WebView profile.',
  labelUrl: 'URL',
  labelProfile: 'Profile',
  verifiedLabel: 'Verified',
  retry: 'Retry',
  settings: 'Settings',
  turnOffTunnel: 'Disable tunnel',
  back: 'Back',
};

export function getMobileStrings(lang: AppLanguage): MobileStrings {
  return lang === 'en' ? en : ps;
}

export function getMobileDir(lang: AppLanguage): 'rtl' | 'ltr' {
  return lang === 'ps' ? 'rtl' : 'ltr';
}
