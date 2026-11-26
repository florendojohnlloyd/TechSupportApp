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
| iPhone | Needs a development build (EAS) | The App Store's Expo Go stops at SDK 54; this app is SDK 57 |
| Browser | Press `w` in the Expo terminal | Demo mode only (see below) |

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
| A date shows "—" on the phone | The phone's JavaScript engine (Hermes) cannot parse dates like "September 16, 2026". Use `YYYY-MM-DD` |

## 6. Knowledge graph

The project has a graphify knowledge graph in `graphify-out/`:

- `graphify query "<question>"` before searching the code.
- `graphify update .` after changing code (no cost).
- The portal has its own graph: `graphify query "<question>" --graph C:/Users/WEB-DEV/esprint-portal-spmt/graphify-out/graph.json`.
