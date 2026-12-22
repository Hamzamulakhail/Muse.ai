import type { AppLanguage } from '../types/account';

export interface UIStrings {
  windowTitle: string;
  appName: string;
  appSubtitle: string;
  accountsHeading: string;
  newAccount: string;
  searchPlaceholder: string;
  clearSearch: string;
  noSearchResults: string;
  emptyAccountsTitle: string;
  emptyAccountsBody: string;
  addFirstAccount: string;

  statusOpen: string;
  statusLoading: string;
  statusIdle: string;
  statusError: string;

  rename: string;
  delete: string;
  cancel: string;
  save: string;
  add: string;
  retry: string;
  close: string;

  addModalTitle: string;
  renameModalTitle: string;
  accountNameLabel: string;
  accountNamePlaceholder: string;
  accountNameRequired: string;
  accountNameTooLong: string;
  markerColorLabel: string;

  deleteModalTitle: string;
  deleteModalBody: (name: string) => string;
  deleteClearSessionLabel: string;
  deleteClearSessionHint: string;
  confirmDelete: string;

  hideSidebar: string;
  showSidebar: string;
  back: string;
  forward: string;
  reload: string;
  home: string;
  openInBrowser: string;

  languageLabel: string;
  privacyShort: string;

  loadErrorTitle: string;
  loadErrorHint: string;

  previewNoticeTitle: string;
  previewNoticeBody: string;
  previewSessionLabel: string;
  previewUrlLabel: string;
  previewIsolationNote: string;

  noActiveAccountTitle: string;
  noActiveAccountBody: string;

  shortcutsHint: string;
  accountsCount: (count: number) => string;
  genericError: string;
}

const ps: UIStrings = {
  windowTitle: 'میوز حسابونه — Muse Multi-Account',
  appName: 'میوز حسابونه',
  appSubtitle: 'د میټا میوز ګڼ حسابونو مدیر',
  accountsHeading: 'حسابونه',
  newAccount: 'نوی حساب',
  searchPlaceholder: 'د حساب لټون...',
  clearSearch: 'لټون پاکول',
  noSearchResults: 'دغه نوم سره کوم حساب ونه موندل شو.',
  emptyAccountsTitle: 'تر اوسه کوم حساب نه دی اضافه شوی',
  emptyAccountsBody:
    'خپل لومړنی میټا میوز حساب اضافه کړئ. هر حساب په جلا او خوندي ناسته کې خلاصېږي ترڅو ننوتل مو سره ګډ نه شي.',
  addFirstAccount: 'لومړی حساب اضافه کړئ',

  statusOpen: 'خلاص',
  statusLoading: 'بارېږي...',
  statusIdle: 'چمتو',
  statusError: 'ستونزه',

  rename: 'نوم بدلول',
  delete: 'حذف کول',
  cancel: 'لغوه',
  save: 'خوندي کول',
  add: 'اضافه کول',
  retry: 'بیا هڅه کول',
  close: 'بندول',

  addModalTitle: 'نوی حساب اضافه کړئ',
  renameModalTitle: 'د حساب نوم بدل کړئ',
  accountNameLabel: 'د حساب نوم',
  accountNamePlaceholder: 'لکه: شخصي حساب، کاري حساب، اصلي حساب...',
  accountNameRequired: 'مهرباني وکړئ د حساب نوم ولیکئ.',
  accountNameTooLong: 'د حساب نوم باید تر ۶۰ تورو زیات نه وي.',
  markerColorLabel: 'د پېژندنې رنګ',

  deleteModalTitle: 'حساب حذف کړئ؟',
  deleteModalBody: (name: string) =>
    `ایا تاسو ډاډه یاست چې «${name}» حساب له لیست څخه حذف کړئ؟`,
  deleteClearSessionLabel: 'د دې حساب خوندي شوې ناسته او کوکیز هم پاکې کړئ',
  deleteClearSessionHint:
    'که دا اختیار غوره وي، په دې حساب کې ثبت شوې ننوتنه به له کمپیوټر څخه پاکه شي.',
  confirmDelete: 'هو، حذف کړئ',

  hideSidebar: 'لارښود پټول',
  showSidebar: 'لارښود ښودل',
  back: 'شاته',
  forward: 'مخکې',
  reload: 'بیا بارول',
  home: 'کورپاڼه',
  openInBrowser: 'په براوزر کې خلاصول',

  languageLabel: 'ژبه',
  privacyShort:
    'هر حساب جلا سیشن لري. ننوتل په لاسي ډول ترسره کېږي؛ پټنومونه نه لوستل کېږي او نه خوندي کېږي.',

  loadErrorTitle: 'د پاڼې په بارولو کې ستونزه راغله',
  loadErrorHint:
    'مهرباني وکړئ خپله انټرنیټ اړیکه وګورئ او بیا هڅه وکړئ، یا پاڼه په خپل اصلي براوزر کې خلاصه کړئ.',

  previewNoticeTitle: 'دا یوازې د ویب مخکتنه ده — اصلي سافټویر وینډوز (.exe) دی',
  previewNoticeBody:
    'دا اوس د وینډوز ډیسکټاپ اپلیکیشن مخکتنه ده. کله چې تاسو دا پروژه GitHub کې build او .exe فایل په وینډوز کې انسټال کړئ، هر حساب به په همدې ځای کې د سافټویر دننه (نه په براوزر کې!) د خپل جلا سیشن سره خلاص شي.',
  previewSessionLabel: 'جلا سیشن',
  previewUrlLabel: 'پته',
  previewIsolationNote:
    'په اصلي وینډوز سافټویر کې ټولې ننوتنې، پاڼې او پاپ اپ کړکۍ دننه په همدې اپلیکیشن کې خلاصېږي او هیڅ حساب په بل نه ګډېږي.',

  noActiveAccountTitle: 'یو حساب وټاکئ یا نوی اضافه کړئ',
  noActiveAccountBody:
    'د کیڼ اړخ لارښود څخه حساب غوره کړئ ترڅو په خپل جلا سیشن کې خلاص شي.',

  shortcutsHint: 'لنډلارې: Ctrl+N نوی حساب · Ctrl+B لارښود',
  accountsCount: (count: number) => `${count} ${count === 1 ? 'حساب' : 'حسابونه'}`,
  genericError: 'یوه ناڅاپي ستونزه راغله. مهرباني وکړئ بیا هڅه وکړئ.',
};

const en: UIStrings = {
  windowTitle: 'Muse Accounts — Multi-Account Manager',
  appName: 'Muse Accounts',
  appSubtitle: 'Meta Muse Multi-Account Manager',
  accountsHeading: 'Accounts',
  newAccount: 'New account',
  searchPlaceholder: 'Search accounts...',
  clearSearch: 'Clear search',
  noSearchResults: 'No accounts match your search.',
  emptyAccountsTitle: 'No accounts added yet',
  emptyAccountsBody:
    'Add your first Meta Muse account. Each account opens in its own isolated, persistent session so your logins stay completely separate.',
  addFirstAccount: 'Add first account',

  statusOpen: 'Open',
  statusLoading: 'Loading...',
  statusIdle: 'Ready',
  statusError: 'Error',

  rename: 'Rename',
  delete: 'Delete',
  cancel: 'Cancel',
  save: 'Save',
  add: 'Add',
  retry: 'Retry',
  close: 'Close',

  addModalTitle: 'Add new account',
  renameModalTitle: 'Rename account',
  accountNameLabel: 'Account name',
  accountNamePlaceholder: 'e.g. Personal, Work, Main account...',
  accountNameRequired: 'Please enter an account name.',
  accountNameTooLong: 'Account name must be 60 characters or fewer.',
  markerColorLabel: 'Marker color',

  deleteModalTitle: 'Delete account?',
  deleteModalBody: (name: string) =>
    `Are you sure you want to remove "${name}" from your accounts list?`,
  deleteClearSessionLabel: "Also clear this account's saved session and cookies",
  deleteClearSessionHint:
    'If checked, the saved sign-in session for this account will be wiped from this computer.',
  confirmDelete: 'Yes, delete',

  hideSidebar: 'Hide sidebar',
  showSidebar: 'Show sidebar',
  back: 'Back',
  forward: 'Forward',
  reload: 'Reload',
  home: 'Home',
  openInBrowser: 'Open in browser',

  languageLabel: 'Language',
  privacyShort:
    'Each account runs in its own isolated session. You sign in manually — passwords are never read or saved.',

  loadErrorTitle: 'Could not load the page',
  loadErrorHint:
    'Check your internet connection and try again, or open the page in your default browser.',

  previewNoticeTitle: 'Web Preview Only — The Real App Is the Windows .exe',
  previewNoticeBody:
    'You are looking at a browser preview of the desktop app. Once you build the .exe via GitHub Actions and install it on Windows, every account opens directly inside the desktop app (not in your browser) with its own isolated login session.',
  previewSessionLabel: 'Session partition',
  previewUrlLabel: 'URL',
  previewIsolationNote:
    'Inside the Windows desktop app, all logins, pages, and sign-in popups stay inside that account’s isolated session.',

  noActiveAccountTitle: 'Select or add an account',
  noActiveAccountBody:
    'Choose an account from the left sidebar to open it in its own separate session.',

  shortcutsHint: 'Shortcuts: Ctrl+N new account · Ctrl+B toggle sidebar',
  accountsCount: (count: number) => `${count} ${count === 1 ? 'account' : 'accounts'}`,
  genericError: 'Something went wrong. Please try again.',
};

const STRINGS: Record<AppLanguage, UIStrings> = { ps, en };

export function getStrings(language: AppLanguage): UIStrings {
  return STRINGS[language] ?? ps;
}

export function getTextDir(language: AppLanguage): 'rtl' | 'ltr' {
  return language === 'ps' ? 'rtl' : 'ltr';
}
