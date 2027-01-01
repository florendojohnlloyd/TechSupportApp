# Setup and running

How to get the app running on this Windows PC (no Android Studio), and how to switch it to the portal.

## 1. Install

- Node.js (v24 is used here) and npm.
- `npm install` in the project folder.
- Optional: `cp .env.example .env` (see [Portal mode](#4-portal-mode)).

## 2. Run on the Android emulator

The Android SDK was installed **without Android Studio** (command-line tools only, per user, no admin):

| Item | Location / value |
|---|---|
| Android SDK | `%LOCALAPPDATA%\Android\Sdk` (platform-tools, emulator, `platforms;android-35`, `system-images;android-35;google_apis;x86_64`) |
| JDK 17 (portable) | `%LOCALAPPDATA%\Programs\Java\jdk-17*` |
| User variables | `ANDROID_HOME`, `JAVA_HOME`, `PATH` (platform-tools, emulator, cmdline-tools\latest\bin) |
| Emulator (AVD) | `TechSupport_Phone`: Pixel 7, Android 15 (API 35), 4 GB RAM, WHPX acceleration |

Start it:

```powershell
emulator -avd TechSupport_Phone        # leave this window open
npx expo start --android               # installs Expo Go on the emulator and opens the app
```

Metro runs on port 8081. The emulator reaches it at the PC's LAN address (`exp://<pc-ip>:8081`).

## 3. Other ways to run

| Where | How | Note |
|---|---|---|
| Android phone | Install **Expo Go** from the Play Store and scan the QR code | Same Wi-Fi as the PC |
| Android phone, anywhere | Install the **test APK** (below) | No PC or Expo needed; works on mobile data |
| iPhone, for trying | Install **Expo Go** from the App Store and scan the QR code with the Camera app (see below) | The App Store's Expo Go runs SDK 58 projects only; this app is SDK 58 (since 2026-12-04) |
| iPhone, to keep | A build from EAS (TestFlight or ad hoc) | Needs the Apple Developer account |
| No iPhone or Mac | An iPhone simulator in the browser (see below) | A simulator, not a phone |
| Browser | Press `w` in the Expo terminal | Demo mode only (see below) |
| Browser, signed in to the portal | A web build served from the portal's own address (see below) | `/fse` on the portal |
| Phone, as an installed web app | The same web build, added to the home screen (see below) | Staging since 2027-01-02; Android and iPhone, no APK needed |

### Web build (portal version)

The same app built for the browser, served by the portal at `/fse` (the Support Scheduler's *Mobile View*; it was its own "Tech Support" card until 2026-12-17). It calls the page's own address, so it shares the portal's sign-in cookie: someone signed in to the portal goes straight in.

1. `node scripts/publish-web.mjs <portal folder>` (e.g. `../esprint-portal-fse`): builds it under `/fse` (about 30 seconds, free) and writes the portal's `public/fse` (the files, ~6.6 MB with the icon fonts, and `web/`'s manifest and icons) and `app/fse/html.ts` (its page and its service worker) from one export. Commit both in the portal as one change; the portal's `tests/fse-module.test.mjs` checks they match.
2. The portal serves the page and `/fse/sw.js` from `app/fse/[[...path]]/route.ts`. A new web release is a portal PR and deploy.

What makes it an app on the phone (2027-01-01) is in `web/` and `src/utils/pwa.js`:

- `web/manifest.webmanifest` and `web/icons/`: the name, the icon (made from `assets/icon.png`) and the start address `/fse?app=1`.
- `web/sw.js`: the service worker. `publish-web.mjs` fills in the build's id, its page and the list of its files. It keeps those to open without signal, shows the notifications, and never touches `/api`. Check it with `node scripts/check-sw.mjs`.
- `src/utils/pwa.js`: installing, turning notifications on, and noticing a new build. On phone builds (APK) every function in it does nothing.

Installing needs https (or localhost). To try it on a phone use staging: a PC's address on the Wi-Fi is not https.

By hand: `WEB_BASE_URL=/fse EXPO_PUBLIC_PORTAL_URL=same-origin npx expo export --platform web --output-dir <folder>` (in Git Bash add `MSYS_NO_PATHCONV=1`, or `/fse` turns into a Windows path). Without `WEB_BASE_URL` the build is for the root of an address, as phone builds are unchanged by it.

On the web: on a laptop (window 600 px wide or more) the app sits in a phone frame in the middle (a 390 px screen, up to 844 px tall; dialogs and sheets open on that screen), and on a phone's browser it fills the screen; each screen has its own address (`/fse/job/<id>`, `/fse/ticket/<id>`, `/fse/tickets`, `/fse/profile`…); the portal's idle rule applies (`me.idleMs`: 12 hours for FSEs, 60 minutes for everyone else; an orange bar in the last minute, then the session ends for the whole portal and the portal's login page opens, in the installed app its own login screen); signing out signs out of the whole portal; no jobs or chats are kept in a browser tab (pending saves are), the installed app keeps them as phones do; *Web View* next to the logo on Home goes back to the Support Scheduler page (`/scheduler`), and on a laptop window 900 px or wider a *Web View | Mobile View* switch beside the frame (on Home only, so a form's unsent text is not lost) does the same, so the browser's Back and a refresh stay in the app; Profile › About says "1.1.0 · web" and the build's id. A new build is the update: an open installed app notices it when it comes back to the front (*New update ready*, *Restart*); a browser tab gets it on reload.

### iPhone testers (Expo Go)

1. On this PC: `npx expo start` (staging address from `.env`). Leave it running while they test: the iPhone runs this PC's code.
2. On the iPhone: install **Expo Go** from the App Store, then scan the QR code in the Expo terminal with the Camera app. Allow Expo Go to find devices on the **local network** when asked.
3. The iPhone must be on the same Wi-Fi as the PC. Elsewhere (mobile data, another office), start with `npx expo start --tunnel` instead (`@expo/ngrok` is already a dev dependency).
4. They sign in with their own portal account, as on Android.

Expo Go is for trying the app. It stops working when the PC stops Expo, and it doesn't get the auto-updates. For iPhones that keep the app, use an EAS build (TestFlight or ad hoc).

If Expo was started in the background (no terminal to show the QR code), make a QR page for `exp://<pc-ip>:8081` with the `toqr` library that Expo itself uses.

### iPhone simulator in the browser (no iPhone or Mac)

Windows can't run Apple's iPhone simulator, but a simulator build can run in the browser.

1. Build it on Expo (the first took 7 minutes; longer when the free plan's queue is busy; 15 iOS builds a month):
   ```
   npx eas-cli@latest build --platform ios --profile simulator
   ```
   The `simulator` profile in `eas.json` makes an iOS Simulator build: no Apple Developer account needed. The portal address comes from the Expo project's **preview** variable (staging), as for the auto-updates.
2. Download the build (a `.tar.gz`) from its page on expo.dev.
3. Run it in the browser, on one of:
   - **Appetize.io**: upload the `.tar.gz`. Free plan: about 30 minutes a month, sessions of 3 minutes.
   - **Expo's own simulators** (`npx eas-cli@latest simulator:start`): sessions up to 115 minutes, but only on a paid Expo plan (Starter or higher). `@muckfaru` is on the free plan.
4. Sign in with a portal account, as on a phone.

It is a simulator: no camera, and the location is simulated. To try newer code, build again.

### Test APK (Android, built on this PC, no Expo account)

The portal address is built into the APK from `.env` at build time, so check `.env` first (staging for testers).

```
npx expo prebuild --platform android --no-install    # makes ./android (git-ignored); then: git checkout -- package.json
cd android
gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64
```

Needs `JAVA_HOME` = JDK 17 and `ANDROID_HOME` = the Android SDK (as in section 2). The first build downloads Gradle and the NDK (about 30 minutes); later builds are quicker, but prebuild empties `./android` when `app.json` changes, which means a full build again. The APK is `android/app/build/outputs/apk/release/app-release.apk`; keep copies to send in `apk/` (git-ignored; not `dist/`, which `eas update` empties).

- Signed with the standard debug key: fine for testers installing by hand, not for the Play Store. A phone can install a newer test APK over the old one only if both use the same key, so keep building it this way until the store build.
- Profile › About shows the version the phone runs: `1.1.0 · APK <build time>`, or `1.1.0 · update <date>` after an auto-update; tapping it checks for a newer update (since 2026-12-17: "You have the latest version", or download + *Restart*). Version 1.1.0 is the SDK 58 app (2026-12-04): APKs of 1.0.0 (SDK 57) no longer get updates and need the new APK.
- Never lower `versionCode` (`android.versionCode` in `app.json`, then prebuild again): a phone refuses an APK older than the one installed.

### Auto-update (EAS Update)

Phones with the test APK get code changes by themselves: the app checks on opening, downloads in the background, and shows the change the next time it is opened. Once a download is done, a **New update ready · Restart** strip shows (above the tabs, and on the login screen) so testers can switch at once; Profile › About shows the update's publish time ("1.1.0 · update Dec 11, 1:08 PM"), to match with the one published. Phones show the strip from the update after the one that brought it (or right away with an APK built after the strip fix of 2026-12-11). Expo project: `@muckfaru/techsupportapp` (expo.dev), channel `main`.

```
npx eas-cli@latest whoami        # must be muckfaru (log in: npx eas-cli@latest login --device)
npx eas-cli@latest update --channel main --platform android --environment preview --message "what changed"
```

- The portal address in an update comes from the Expo project's **preview** environment variable `EXPO_PUBLIC_PORTAL_URL` (staging; see `npx eas-cli@latest env:list --environment preview`), **not** from `.env`: with `--environment`, `.env` is not read. Without that variable an update has no portal address and every tester's phone drops to demo data. To move testers to another portal, change that variable (`env:set … --force`), then publish.
- After publishing, check the address is in it: `dist/_expo/static/js/android/*.hbc` must contain `spmt-sandbox.onrender.com`.
- Only JavaScript changes travel this way. A new native library (e.g. an in-app map), a new permission or other native `app.json` settings need a new APK: raise `version` in `app.json` (old APKs then stop taking updates meant for the new one), prebuild and build again.
- Anyone signed in to the Expo account can push code to every tester's phone: keep two-factor login on for it.

## 4. Portal mode

1. Put the portal address in `.env`:
   ```
   EXPO_PUBLIC_PORTAL_URL=https://spmt-sandbox.onrender.com
   ```
   | Portal | Address | Data |
   |---|---|---|
   | Staging (testing) | `https://spmt-sandbox.onrender.com` (Render, portal branch `sandbox`) | Practice data, own database |
   | Production | `https://portal.esprintmedia.com` (AWS Amplify, portal branch `main`) | Real company data |
2. Restart Expo so it reads `.env`: `npx expo start --clear`.
3. Sign in with a **portal account**. The person must be on the Scheduler's staff list (matched by name) to see jobs.

Good to know:
- Staging and production share **one login system (Cognito)**: accounts used on staging are real accounts.
- Staging runs on Render's free plan and sleeps when idle: the first request can take about a minute.
- Staging does **not** deploy on push. After pushing to the portal's `sandbox` branch, deploy it by hand: Render dashboard › `spmt-sandbox` › **Manual Deploy** › **Deploy latest commit** (a few minutes; uses Render build minutes).
- The portal needs the `/api/scheduler/my-jobs` route (portal branch `mobile-api`). Check it is there: opening `<portal>/api/scheduler/my-jobs` in a browser should answer "Unauthorized", not "404".
- The browser preview (`w`) cannot sign in to the portal (the login cookie is blocked across sites). Use the emulator, a phone, or a web build served from the portal's own address (see Web build).

## 5. Troubleshooting

| Problem | Fix |
|---|---|
| Emulator screen is black | The display is asleep: `adb shell input keyevent KEYCODE_WAKEUP`; keep it on with `adb shell svc power stayon true` |
| "Port 8081 is being used by another process" | An old Expo server is still running: stop that `node` process, then start Expo again |
| "Cannot connect to Expo CLI" on the emulator | Reopen the app: `adb shell am start -a android.intent.action.VIEW -d exp://<pc-ip>:8081 host.exp.exponent` |
| A change does not show | Open the dev menu (`adb shell input keyevent 82`) and tap **Reload** |
| "Running multiple emulators with the same AVD" | The emulator is already running; check with `adb devices` |
| `sdkmanager` / `avdmanager` say a package path is invalid | PowerShell splits `system-images;android-35;...` on `;`. Call them through `cmd /c` with the package name in double quotes |
| APK build: `ninja: error: mkdir(CMakeFiles/reanimated.dir/C_/Users/…): No such file or directory` or "Filename longer than 260 characters" | Windows' 260-character path limit: Reanimated's and Gesture Handler's sources sit too deep. `plugins/withShortCmakePaths.js` (in `app.json`) sets `expo.android.cmakeObjectPathMax=256` in `android/gradle.properties`, so CMake shortens long paths; prebuild again if that line is missing. Delete a failed `node_modules\react-native-reanimated\android\.cxx` with `cmd /c 'rd /s /q "\\?\C:\…\.cxx"'` (normal delete can't reach the long paths). Don't build from a drive root (`subst T:`): Expo's autolinking can't find `package.json` there |
| APK build: "Unable to delete file … classes.jar" | An earlier build's Gradle or Kotlin daemon still holds it: `gradlew.bat --stop`, end the leftover `java` processes (Kotlin compile daemon), build again |
| A date shows "—" on the phone | The phone's JavaScript engine (Hermes) cannot parse dates like "September 16, 2026". Use `YYYY-MM-DD` |
| *Send Email* (client e-sign) says "The email could not be sent. Check the address and try again." | The portal server has no email sender. In its settings (staging: Render › `spmt-sandbox` › **Environment**; production: Amplify › **Environment variables**) set `CHATBOT_EMAIL_FROM` to an address on `esprintmedia.com`, e.g. `ES Print Media <noreply@esprintmedia.com>`. Despite the name it is the sender of every portal email (it began with the chatbot's codes); the whole domain is verified in AWS SES. Render also needs AWS keys allowed `ses:SendEmail` (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`); Amplify uses its own AWS role. Then **Save, rebuild, and deploy**. Status: NETSUITE_INTEGRATION_PLAN.md › Client e-sign |

## 6. Knowledge graph

The project has a graphify knowledge graph in `graphify-out/`:

- `graphify query "<question>"` before searching the code.
- `graphify update .` after changing code (no cost).
- The portal has its own graph: `graphify query "<question>" --graph C:/Users/WEB-DEV/esprint-portal-spmt/graphify-out/graph.json`.
