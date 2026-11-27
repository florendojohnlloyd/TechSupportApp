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
| iPhone | Needs a development build (EAS) | The App Store's Expo Go stops at SDK 54; this app is SDK 57 |
| Browser | Press `w` in the Expo terminal | Demo mode only (see below) |

### Test APK (Android, built on this PC, no Expo account)

The portal address is built into the APK from `.env` at build time, so check `.env` first (staging for testers).

```
npx expo prebuild --platform android --no-install    # makes ./android (git-ignored); then: git checkout -- package.json
cd android
gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64
```

Needs `JAVA_HOME` = JDK 17 and `ANDROID_HOME` = the Android SDK (as in section 2). The first build downloads Gradle and the NDK (about 30 minutes); later builds are quicker, but prebuild empties `./android` when `app.json` changes, which means a full build again. The APK is `android/app/build/outputs/apk/release/app-release.apk`; keep copies to send in `apk/` (git-ignored; not `dist/`, which `eas update` empties).

- Signed with the standard debug key: fine for testers installing by hand, not for the Play Store. A phone can install a newer test APK over the old one only if both use the same key, so keep building it this way until the store build.
- Profile › About shows the version the phone runs: `1.0.0 · APK <build time>`, or `1.0.0 · update <date>` after an auto-update.
- Never lower `versionCode` (`android.versionCode` in `app.json`, then prebuild again): a phone refuses an APK older than the one installed.

### Auto-update (EAS Update)

Phones with the test APK get code changes by themselves: the app checks on opening, downloads in the background, and shows the change the next time it is opened. Expo project: `@muckfaru/techsupportapp` (expo.dev), channel `main`.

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
- The browser preview cannot sign in to the portal (the login cookie is blocked across sites). Use the emulator or a phone.

## 5. Troubleshooting

| Problem | Fix |
|---|---|
| Emulator screen is black | The display is asleep: `adb shell input keyevent KEYCODE_WAKEUP`; keep it on with `adb shell svc power stayon true` |
| "Port 8081 is being used by another process" | An old Expo server is still running: stop that `node` process, then start Expo again |
| "Cannot connect to Expo CLI" on the emulator | Reopen the app: `adb shell am start -a android.intent.action.VIEW -d exp://<pc-ip>:8081 host.exp.exponent` |
| A change does not show | Open the dev menu (`adb shell input keyevent 82`) and tap **Reload** |
| "Running multiple emulators with the same AVD" | The emulator is already running; check with `adb devices` |
| `sdkmanager` / `avdmanager` say a package path is invalid | PowerShell splits `system-images;android-35;...` on `;`. Call them through `cmd /c` with the package name in double quotes |
| APK build: "Unable to delete file … classes.jar" | An earlier build's Gradle or Kotlin daemon still holds it: `gradlew.bat --stop`, end the leftover `java` processes (Kotlin compile daemon), build again |
| A date shows "—" on the phone | The phone's JavaScript engine (Hermes) cannot parse dates like "September 16, 2026". Use `YYYY-MM-DD` |

## 6. Knowledge graph

The project has a graphify knowledge graph in `graphify-out/`:

- `graphify query "<question>"` before searching the code.
- `graphify update .` after changing code (no cost).
- The portal has its own graph: `graphify query "<question>" --graph C:/Users/WEB-DEV/esprint-portal-spmt/graphify-out/graph.json`.
