import type { AppLanguage, WireGuardErrorCode } from '../types/account';

export interface UIStrings {
  windowTitle: string;
  appName: string;
  appSubtitle: string;
  platformMuse: string;
  platformTikTok: string;
  platformLabel: string;
  uploadVideo: string;
  accountsHeading: string;
  newAccount: string;
  searchPlaceholder: string;
  clearSearch: string;
  noSearchResults: string;
  emptyAccountsTitle: string;
  emptyAccountsBody: string;
  addFirstAccount: string;

  openAccount: string;
  closeAccount: string;
  openAll: string;
  closeAll: string;
  moreActions: string;

  statusOpen: string;
  statusLoading: string;
  statusClosed: string;
  statusError: string;
  statusWgConnecting: string;
  statusWgProtected: string;
  statusWgArmed: string;
  statusWgError: string;

  rename: string;
  edit: string;
  delete: string;
  cancel: string;
  save: string;
  add: string;
  retry: string;
  close: string;
  openSettings: string;

  addModalTitle: string;
  renameModalTitle: string;
  accountNameLabel: string;
  accountNamePlaceholder: string;
  accountNameRequired: string;
  accountNameTooLong: string;
  markerColorLabel: string;
  advancedProxyToggle: string;
  proxyLabel: string;
  proxyPlaceholder: string;
  proxyHint: string;
  proxyInvalid: string;

  wgSectionTitle: string;
  wgToggleLabel: string;
  wgToggleHint: string;
  wgConfigLabel: string;
  wgNoConfig: string;
  wgSelectFile: string;
  wgReplaceFile: string;
  wgRemoveFile: string;
  wgSaveFirstHint: string;
  wgQuickOn: string;
  wgQuickOff: string;
  wgBlockedTitle: string;
  wgBlockedBody: string;
  wgTurnOffHint: string;
  wgConnectingTitle: string;
  wgConnectingBody: string;
  wgErrorText: (code?: WireGuardErrorCode | string | null) => string;

  deleteModalTitle: string;
  deleteModalBody: (name: string) => string;
  deleteClearSessionLabel: string;
  deleteClearSessionHint: string;
  confirmDelete: string;

  hideSidebar: string;
  showSidebar: string;
  resizeSidebar: string;
  back: string;
  forward: string;
  reload: string;
  home: string;
  openInBrowser: string;

  languageLabel: string;
  poweredBy: string;

  closedAccountTitle: string;
  closedAccountBody: string;
  closedAccountHint: string;

  loadErrorTitle: string;
  loadErrorHint: string;

  previewNoticeTitle: string;
  previewNoticeBody: string;
  previewSessionLabel: string;
  previewUrlLabel: string;
  previewProxyLabel: string;
  previewIsolationNote: string;

  noActiveAccountTitle: string;
  noActiveAccountBody: string;

  checkForUpdates: string;
  updateModalTitle: string;
  updateCurrentVersion: string;
  updateLatestVersion: string;
  updateChecking: string;
  updateUpToDate: string;
  updateAvailable: (version: string) => string;
  updateDownloading: (percent: number) => string;
  updateDownloaded: (version: string) => string;
  updateUnavailable: string;
  updateDownloadBtn: string;
  updateInstallBtn: string;
  updateCheckNowBtn: string;
  updateManualHint: string;

  shortcutsHint: string;
  openCount: (open: number, total: number) => string;
  genericError: string;
}

function getWgErrorPashto(code?: WireGuardErrorCode | string | null): string {
  switch (code) {
    case 'NO_CONFIG':
      return 'د WireGuard فایل (.conf) نه دی انتخاب شوی. مهرباني وکړئ فایل ورکړئ یا دا تڼۍ بنده کړئ.';
    case 'BINARY_MISSING':
      return 'د wireproxy.exe وسیله په دې سافټویر کې ونه موندل شوه. وروستۍ Windows نسخه انسټال کړئ.';
    case 'INVALID_CONFIG':
      return 'دا .conf فایل سم نه دی یا نیمګړی دی. مهرباني وکړئ نوی فایل انتخاب کړئ.';
    case 'START_FAILED':
      return 'د WireGuard تونل پیل نه شو. فایل وګورئ یا نوی کانفیګ ورکړئ.';
    case 'TIMEOUT':
      return 'تونل وصل نه شو — کېدای شي .conf فایل اکسپیر وي یا انټرنیټ کمزوری وي.';
    case 'TUNNEL_DROPPED':
      return 'د کار پر مهال د WireGuard اړیکه پرې شوه. ستاسو اصلي IP د خوندي پاتې کېدو لپاره اکونټ سمدستي بند شو.';
    default:
      return code ? String(code) : 'د WireGuard تونل وصل نه شو.';
  }
}

function getWgErrorEnglish(code?: WireGuardErrorCode | string | null): string {
  switch (code) {
    case 'NO_CONFIG':
      return 'No WireGuard (.conf) file is selected. Import a file or turn off the Kill Switch.';
    case 'BINARY_MISSING':
      return 'wireproxy.exe was not found in this build. Please install the latest Windows release.';
    case 'INVALID_CONFIG':
      return 'The selected .conf file is invalid or incomplete. Please import a valid file.';
    case 'START_FAILED':
      return 'Could not start the WireGuard tunnel. Check your .conf file and try again.';
    case 'TIMEOUT':
      return 'Tunnel could not connect — the .conf file may be expired or your connection timed out.';
    case 'TUNNEL_DROPPED':
      return 'WireGuard tunnel dropped mid-session. Account was closed immediately to protect your real IP.';
    default:
      return code ? String(code) : 'WireGuard tunnel failed to connect.';
  }
}

const ps: UIStrings = {
  windowTitle: 'RM Multi Accounts — جلا حسابونه',
  appName: 'RM Multi Accounts',
  appSubtitle: 'د جلا ناستو خوندي مدیر',
  platformMuse: 'میوز',
  platformTikTok: 'ټیک ټاک',
  platformLabel: 'پلاتفارم',
  uploadVideo: 'ویډیو اپلوډ',
  accountsHeading: 'حسابونه',
  newAccount: 'نوی حساب',
  searchPlaceholder: 'د حساب لټون...',
  clearSearch: 'لټون پاکول',
  noSearchResults: 'دغه نوم سره کوم حساب ونه موندل شو.',
  emptyAccountsTitle: 'تر اوسه کوم حساب نه دی اضافه شوی',
  emptyAccountsBody:
    'خپل لومړنی میوز یا ټیک ټاک حساب اضافه کړئ. هر حساب په بشپړه توګه بند پاتې کېږي ترڅو تاسو پخپله خلاص نه کړئ.',
  addFirstAccount: 'لومړی حساب اضافه کړئ',

  openAccount: 'خلاصول',
  closeAccount: 'بندول',
  openAll: 'ټول خلاص',
  closeAll: 'ټول بند',
  moreActions: 'نور انتخابونه',

  statusOpen: 'خلاص',
  statusLoading: 'بارېږي...',
  statusClosed: 'بند · آفلاین',
  statusError: 'ستونزه',
  statusWgConnecting: 'WG وصلېږي...',
  statusWgProtected: 'خلاص · WG',
  statusWgArmed: 'بند · WG تیار',
  statusWgError: 'WG وصل نه شو',

  rename: 'تنظیمات',
  edit: 'سمول',
  delete: 'حذف کول',
  cancel: 'لغوه',
  save: 'خوندي کول',
  add: 'اضافه کول',
  retry: 'بیا هڅه کول',
  close: 'بندول',
  openSettings: 'تنظیمات / فایل بدلول',

  addModalTitle: 'نوی حساب اضافه کړئ',
  renameModalTitle: 'د حساب تنظیمات',
  accountNameLabel: 'د حساب نوم',
  accountNamePlaceholder: 'لکه: شخصي حساب، کاري حساب، اصلي حساب...',
  accountNameRequired: 'مهرباني وکړئ د حساب نوم ولیکئ.',
  accountNameTooLong: 'د حساب نوم باید تر ۶۰ تورو زیات نه وي.',
  markerColorLabel: 'د پېژندنې رنګ',
  advancedProxyToggle: 'پرمختللی: دستی Proxy ادرس (اختیاري)',
  proxyLabel: 'جلا Proxy (اختیاري)',
  proxyPlaceholder: 'لکه: http://127.0.0.1:8080 یا socks5://host:port',
  proxyHint:
    'که د WireGuard پر ځای جلا Proxy کاروئ، دلته یې ولیکئ. پټنوم مه پکې لیکئ.',
  proxyInvalid: 'پراکسی باید د http://، https://، socks4:// یا socks5:// په بڼه وي.',

  wgSectionTitle: 'WireGuard Kill Switch (.conf)',
  wgToggleLabel: 'د WireGuard سخت خوندیتوب (یوازې د دې اکونټ لپاره)',
  wgToggleHint:
    'کله چې دا چالان (ON) وي، ترڅو چې تونل رښتیا وصل شوی نه وي اکونټ به هیڅکله خلاص نه شي — حتی که فایل اکسپیر یا خراب وي. ستاسو د کمپیوټر نور انټرنیټ نه بدلوي.',
  wgConfigLabel: 'انتخاب شوی فایل',
  wgNoConfig: 'کوم .conf فایل نه دی انتخاب شوی',
  wgSelectFile: 'فایل انتخاب کړئ (.conf)',
  wgReplaceFile: 'نوی فایل انتخاب',
  wgRemoveFile: 'فایل لرې کول',
  wgSaveFirstHint: 'لومړی حساب جوړ کړئ، بیا یې په تنظیماتو کې .conf فایل ورکړئ.',
  wgQuickOn: 'WireGuard بند کړئ',
  wgQuickOff: 'WireGuard چالان کړئ',
  wgBlockedTitle: 'اکونټ د خوندیتوب لپاره بند پاتې شو',
  wgBlockedBody:
    'دا اکونټ ستاسو د اصلي IP د خوندي ساتلو لپاره خلاص نه شو. نوی سم .conf فایل ورکړئ یا د WireGuard تڼۍ بنده کړئ.',
  wgTurnOffHint: 'تاسو کولای شئ مستقیم له تنظیماتو یا ⋮ مینو څخه WireGuard بند کړئ.',
  wgConnectingTitle: 'د WireGuard تونل وصلېږي...',
  wgConnectingBody:
    'مهرباني وکړئ یو څو ثانیې صبر وکړئ. ترڅو چې اتصال تایید شوی نه وي، اکونټ به خلاص نه شي.',
  wgErrorText: getWgErrorPashto,

  deleteModalTitle: 'حساب حذف کړئ؟',
  deleteModalBody: (name: string) =>
    `ایا تاسو ډاډه یاست چې «${name}» حساب له لیست څخه حذف کړئ؟`,
  deleteClearSessionLabel: 'د دې حساب خوندي شوې ناسته او کوکیز هم پاکې کړئ',
  deleteClearSessionHint:
    'که دا اختیار غوره وي، په دې حساب کې ثبت شوې ننوتنه به له کمپیوټر څخه پاکه شي.',
  confirmDelete: 'هو، حذف کړئ',

  hideSidebar: 'لارښود پټول',
  showSidebar: 'لارښود ښودل',
  resizeSidebar: 'د نري یا پلن کولو لپاره کش کړئ · دوه ځله کلیک د بېرته عادي کېدو لپاره',
  back: 'شاته',
  forward: 'مخکې',
  reload: 'بیا بارول',
  home: 'کورپاڼه',
  openInBrowser: 'په براوزر کې خلاصول',

  languageLabel: 'ژبه',
  poweredBy: 'Powered By Rafiullah Mulakhail',

  closedAccountTitle: 'دا حساب اوس بند دی',
  closedAccountBody:
    'دا حساب دا مهال انټرنیټ او ستاسو IP ته هیڅ لاسرسی نه لري. کله چې د «خلاصول» تڼۍ ووهئ، په خپل جلا سیشن کې به وصل شي.',
  closedAccountHint: 'د بندولو پر مهال ستاسو خوندي شوې ننوتنه (cookies) نه پاکېږي.',

  loadErrorTitle: 'د پاڼې په بارولو کې ستونزه راغله',
  loadErrorHint:
    'مهرباني وکړئ خپله انټرنیټ اړیکه یا Proxy وګورئ او بیا هڅه وکړئ.',

  previewNoticeTitle: 'دا یوازې د ویب مخکتنه ده — اصلي سافټویر وینډوز (.exe) دی',
  previewNoticeBody:
    'دا اوس د وینډوز ډیسکټاپ اپلیکیشن مخکتنه ده. په اصلي وینډوز سافټویر کې هر حساب دلته دننه په خپل جلا سیشن کې خلاصېږي او تر خلاصولو مخکې هیڅ انټرنیټ ته لاسرسی نه لري.',
  previewSessionLabel: 'جلا سیشن',
  previewUrlLabel: 'پته',
  previewProxyLabel: 'پراکسی',
  previewIsolationNote:
    'د بندولو پر مهال د حساب ټولې اړیکې پرې کېږي خو ستاسو ننوتنه خوندي پاتې کېږي.',

  noActiveAccountTitle: 'یو حساب وټاکئ یا نوی اضافه کړئ',
  noActiveAccountBody:
    'د کیڼ اړخ لارښود څخه حساب غوره کړئ. هیڅ حساب تر ستاسو د خلاصولو مخکې انټرنیټ ته نه وصل کېږي.',

  checkForUpdates: 'اپډیټ وګوره',
  updateModalTitle: 'د سافټویر اپډیټ',
  updateCurrentVersion: 'اوسنۍ نسخه',
  updateLatestVersion: 'وروستۍ نسخه',
  updateChecking: 'نوی اپډیټ کتل کېږي...',
  updateUpToDate: 'تاسو وروستۍ نسخه کاروئ.',
  updateAvailable: (version: string) => `نوې نسخه (${version}) شتون لري!`,
  updateDownloading: (percent: number) => `ډاونلوډېږي... ${percent}%`,
  updateDownloaded: (version: string) =>
    `نوې نسخه (${version}) ډاونلوډ شوه. د انسټال لپاره اپلیکیشن بیا پیل کړئ.`,
  updateUnavailable:
    'په مخکتنه یا غیر انسټال شوي حالت کې اتومات اپډیټ نه کار کوي. په اصلي وینډوز (.exe) اپلیکیشن کې به دلته کار وکړي.',
  updateDownloadBtn: 'اپډیټ ډاونلوډ کړئ',
  updateInstallBtn: 'انسټال او بیا پیل',
  updateCheckNowBtn: 'بیا کتل',
  updateManualHint:
    'اپلیکیشن پخپله انټرنیټ ته نه وصل کېږي؛ اپډیټ یوازې هغه وخت کتل کېږي چې تاسو دلته کلیک وکړئ.',

  shortcutsHint: 'لنډلارې: Ctrl+N نوی حساب · Ctrl+B لارښود',
  openCount: (open: number, total: number) => `${open} / ${total} خلاص`,
  genericError: 'یوه ناڅاپي ستونزه راغله. مهرباني وکړئ بیا هڅه وکړئ.',
};

const en: UIStrings = {
  windowTitle: 'RM Multi Accounts',
  appName: 'RM Multi Accounts',
  appSubtitle: 'Isolated Session Manager',
  platformMuse: 'Muse',
  platformTikTok: 'TikTok',
  platformLabel: 'Platform',
  uploadVideo: 'Upload video',
  accountsHeading: 'Accounts',
  newAccount: 'New account',
  searchPlaceholder: 'Search accounts...',
  clearSearch: 'Clear search',
  noSearchResults: 'No accounts match your search.',
  emptyAccountsTitle: 'No accounts added yet',
  emptyAccountsBody:
    'Add your first Muse or TikTok account. Every account stays completely closed and offline until you explicitly open it.',
  addFirstAccount: 'Add first account',

  openAccount: 'Open',
  closeAccount: 'Close',
  openAll: 'Open all',
  closeAll: 'Close all',
  moreActions: 'More actions',

  statusOpen: 'Open',
  statusLoading: 'Loading...',
  statusClosed: 'Closed · Offline',
  statusError: 'Error',
  statusWgConnecting: 'WG connecting...',
  statusWgProtected: 'Open · WG',
  statusWgArmed: 'Closed · WG ready',
  statusWgError: 'WG failed',

  rename: 'Settings',
  edit: 'Edit',
  delete: 'Delete',
  cancel: 'Cancel',
  save: 'Save',
  add: 'Add',
  retry: 'Retry',
  close: 'Close',
  openSettings: 'Settings / Replace file',

  addModalTitle: 'Add new account',
  renameModalTitle: 'Account settings',
  accountNameLabel: 'Account name',
  accountNamePlaceholder: 'e.g. Personal, Work, Main account...',
  accountNameRequired: 'Please enter an account name.',
  accountNameTooLong: 'Account name must be 60 characters or fewer.',
  markerColorLabel: 'Marker color',
  advancedProxyToggle: 'Advanced: Manual proxy URL (optional)',
  proxyLabel: 'Separate proxy (optional)',
  proxyPlaceholder: 'e.g. http://127.0.0.1:8080 or socks5://host:port',
  proxyHint:
    'Optional manual proxy if not using WireGuard. Do not enter passwords here.',
  proxyInvalid: 'Proxy must use http://, https://, socks4://, or socks5://.',

  wgSectionTitle: 'WireGuard Kill Switch (.conf)',
  wgToggleLabel: 'Require WireGuard for this account only',
  wgToggleHint:
    'When ON, this account will NEVER open until its WireGuard tunnel connects — expired or broken files stay safely locked offline. Your computer internet is never changed.',
  wgConfigLabel: 'Selected config',
  wgNoConfig: 'No .conf file selected',
  wgSelectFile: 'Select .conf file',
  wgReplaceFile: 'Replace file',
  wgRemoveFile: 'Remove',
  wgSaveFirstHint: 'Create the account first, then attach a .conf file in Settings.',
  wgQuickOn: 'Turn off WireGuard',
  wgQuickOff: 'Turn on WireGuard',
  wgBlockedTitle: 'Account stayed closed for your safety',
  wgBlockedBody:
    'To prevent leaking your real IP, this account was blocked from opening. Replace the .conf file or turn off WireGuard.',
  wgTurnOffHint: 'You can turn off WireGuard anytime from Settings or the ⋮ menu.',
  wgConnectingTitle: 'Connecting WireGuard tunnel...',
  wgConnectingBody:
    'Please wait a few seconds while the tunnel is verified. The account will only open once connected.',
  wgErrorText: getWgErrorEnglish,

  deleteModalTitle: 'Delete account?',
  deleteModalBody: (name: string) =>
    `Are you sure you want to remove "${name}" from your accounts list?`,
  deleteClearSessionLabel: "Also clear this account's saved session and cookies",
  deleteClearSessionHint:
    'If checked, the saved sign-in session for this account will be wiped from this computer.',
  confirmDelete: 'Yes, delete',

  hideSidebar: 'Hide sidebar',
  showSidebar: 'Show sidebar',
  resizeSidebar: 'Drag to resize · Double-click to reset',
  back: 'Back',
  forward: 'Forward',
  reload: 'Reload',
  home: 'Home',
  openInBrowser: 'Open in browser',

  languageLabel: 'Language',
  poweredBy: 'Powered By Rafiullah Mulakhail',

  closedAccountTitle: 'This account is closed',
  closedAccountBody:
    'This account currently has zero internet or IP access. Click Open to connect it inside its own isolated session.',
  closedAccountHint: 'Closing an account keeps your saved login session intact.',

  loadErrorTitle: 'Could not load the page',
  loadErrorHint: 'Check your internet connection or proxy settings and try again.',

  previewNoticeTitle: 'Web Preview Only — The Real App Is the Windows .exe',
  previewNoticeBody:
    'You are looking at a browser preview. Inside the Windows desktop app, every account stays offline until opened and connects strictly inside its own isolated session.',
  previewSessionLabel: 'Session partition',
  previewUrlLabel: 'URL',
  previewProxyLabel: 'Proxy',
  previewIsolationNote:
    'Closing an account drops all active connections while preserving your saved login session.',

  noActiveAccountTitle: 'Select or add an account',
  noActiveAccountBody:
    'Choose an account from the left sidebar. No account connects to the internet until you open it.',

  checkForUpdates: 'Check for updates',
  updateModalTitle: 'Software Updates',
  updateCurrentVersion: 'Current version',
  updateLatestVersion: 'Latest version',
  updateChecking: 'Checking for updates...',
  updateUpToDate: 'You are using the latest version.',
  updateAvailable: (version: string) => `Version ${version} is available!`,
  updateDownloading: (percent: number) => `Downloading... ${percent}%`,
  updateDownloaded: (version: string) =>
    `Version ${version} is ready. Restart the app to install it.`,
  updateUnavailable:
    'In-app updates only run in the installed Windows (.exe) application.',
  updateDownloadBtn: 'Download update',
  updateInstallBtn: 'Install & restart',
  updateCheckNowBtn: 'Check again',
  updateManualHint:
    'The app never checks the internet automatically on startup; updates are only checked when you click here.',

  shortcutsHint: 'Shortcuts: Ctrl+N new account · Ctrl+B toggle sidebar',
  openCount: (open: number, total: number) => `${open} / ${total} open`,
  genericError: 'Something went wrong. Please try again.',
};

const STRINGS: Record<AppLanguage, UIStrings> = { ps, en };

export function getStrings(language: AppLanguage): UIStrings {
  return STRINGS[language] ?? ps;
}

export function getTextDir(language: AppLanguage): 'rtl' | 'ltr' {
  return language === 'ps' ? 'rtl' : 'ltr';
}
