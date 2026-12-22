# میوز حسابونه — Muse Multi-Account Manager

د وینډوز لپاره یو خوندي **Electron** ډیسکټاپ اپلیکیشن چې تاسو ته اجازه درکوي په **پښتو (RTL)** انٹرفیس کې ګڼ **Meta Muse (`https://muse.ai`)** حسابونه په جلا او خوندي سیشنونو کې مدیریت کړئ.

## ځانګړتیاوې

- **کیڼ اړخ لارښود (Left Sidebar):** د حسابونو اضافه کول، نوم بدلول، حذف کول، او لټون.
- **بشپړ جلا سیشنونه:** هر حساب خپل جلا `WebContentsView` لري د `persist:account-<ID>` سیشن سره، نو کوکیز او ننوتنې له یو بله جلا پاتې کېږي.
- **بې له بیا بارولو بدلول:** کله چې تاسو له یوه حسابه بل حساب ته اوړئ، نور حسابونه بیا نه بارېږي او له حسابه نه وځي (صرف پټېږي).
- **خوندي او لاسي ننوتنه:** ننوتل یوازې په لاسي ډول ترسره کېږي. اپلیکیشن هیڅ پټنوم نه لولي، نه خوندي کوي، او هیڅ ډول اتوماتیک یا scraping کار نه کوي.
- **د Electron سخت امنیت:** `contextIsolation: true`، `nodeIntegration: false`، `sandbox: true`، او په `muse.ai` پاڼو کې هیڅ `preload` سکریپټ نه داخلېږي.
- **دوه ژبیز انٹرفیس (پښتو / English):** د کیڼ لارښود په لاندنۍ برخه کې په یوه کلیک سره د پښتو (RTL) او انګلیسی (LTR) ترمنځ بدلېدنه او د ټاکل شوې ژبې خوندي ساتنه.
- **وینډوز NSIS انسټالر:** د `electron-builder` په واسطه د `.exe` انسټالر جوړول.

## د پروژې جوړښت

- `electron/main.ts` — د Electron اصلي پروسه (`BrowserWindow` + د هر حساب لپاره `WebContentsView`).
- `electron/preload.ts` — خوندي `contextBridge` پل (`window.museManager`).
- `electron/accountStore.ts` — یوازې د حسابونو غیر حساس معلومات (`id`, `name`, `color`, نیټې) په `accounts.json` کې خوندي کوي.
- `src/` — د React + TypeScript + Tailwind په پښتو RTL انٹرفیس.
- `src/types/account.ts` — شریک ډولونه او IPC قرارداد.
- `scripts/build-electron.mjs` — د `esbuild` او `vite` له لارې د Electron او UI جوړولو سکریپټ.
- `build/icon.ico` و `build/icon.png` — د وینډوز اپلیکیشن او انسټالر آیکونونه.
- `electron-builder.yml` — د وینډوز NSIS ترتیب.
- `.github/workflows/build.yml` — د `windows-latest` لاسي GitHub Actions بِلډ کاري بهیر.

## په GitHub Actions کې د `.exe` جوړول

1. دا پروژه خپل GitHub ریپوزیټري ته پورته کړئ.
2. په GitHub کې د **Actions** ټب خلاص کړئ.
3. کیڼ اړخ ته **Build Windows Installer** وټاکئ.
4. په **Run workflow** کلیک وکړئ.
5. کله چې بِلډ بشپړ شي، له **Artifacts** برخې څخه `muse-accounts-windows-installer` (د `Muse-Accounts-Setup-1.0.0.exe` فایل) ډاونلوډ کړئ.

## په خپل کمپیوټر (Windows) کې چلول

```bash
npm install
npm run electron:start
```

د انسټالر `.exe` فایل جوړولو لپاره:

```bash
npm run build:win
```

جوړ شوی `.exe` فایل به په `release/` فولډر کې وي.

## لنډلارې

- `Ctrl + N` — نوی حساب اضافه کول
- `Ctrl + B` — کیڼ لارښود پټول / ښودل
- `Ctrl + 1..9` — حسابونو ته چټک بدلېدل
