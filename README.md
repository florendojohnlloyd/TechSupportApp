# TechSupport — ES Print Field Service App

A mobile app for ES Print's technical support workflow, built with **React Native (Expo SDK 58)**. It runs in one of two modes:

| Mode | When | Who uses it | Data |
|---|---|---|---|
| **Demo** | `EXPO_PUBLIC_PORTAL_URL` is empty (default) | Support, Branch Manager, Field Service Engineer (FSE) | Sample tickets built into the app, reset on every reload |
| **Portal** | `EXPO_PUBLIC_PORTAL_URL` points to the ES Print portal | FSEs, signing in with their portal account | Their jobs from the portal's Support Scheduler |

In portal mode the app is the FSE's tool in the field; managers keep scheduling in the portal. See [NETSUITE_INTEGRATION_PLAN.md](NETSUITE_INTEGRATION_PLAN.md).

## Quick start

```bash
npm install
cp .env.example .env      # optional: set EXPO_PUBLIC_PORTAL_URL for portal mode
npx expo start            # add --clear after changing .env
```

- **Android:** the emulator on this PC (see [docs/SETUP.md](docs/SETUP.md)) or a phone with Expo Go.
- **iPhone:** Expo Go from the App Store (it runs SDK 58, as this app does): scan the QR code with the Camera app. See [docs/SETUP.md](docs/SETUP.md#iphone-testers-expo-go).
- **Web:** press `w` for demo mode (the preview can't keep the portal's login cookie). A web build served from the portal's own address signs in: see [docs/SETUP.md](docs/SETUP.md#web-build-portal-version-test).

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Support | support@demo.com | demo123 |
| Branch Manager | manager@demo.com | demo123 |
| Field Engineer | fse@demo.com | demo123 |

The login screen's Quick Login buttons fill these in. They are hidden in portal mode.

## Documentation

| Doc | What's in it |
|---|---|
| [docs/SETUP.md](docs/SETUP.md) | Setting up and running the app, the Android emulator, portal mode, troubleshooting |
| [docs/APP_FLOW.md](docs/APP_FLOW.md) | Roles, screens, the ticket lifecycle and its statuses |
| [NETSUITE_INTEGRATION_PLAN.md](NETSUITE_INTEGRATION_PLAN.md) | How the app connects to the portal and NetSuite: plan, status, open decisions |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | What changed, by date |
| [docs/mockups/portal-integration-mockup.html](docs/mockups/portal-integration-mockup.html) | Mockup of the portal-connected flow (open in a browser) |
| [docs/mockups/app-roles-mockup.html](docs/mockups/app-roles-mockup.html) | Mockup of the app's screens for Support, Branch Manager and FSE on the portal (option A) |

**When you change the app, add a line to [docs/CHANGELOG.md](docs/CHANGELOG.md) and update the doc it affects in the same commit.**

## Project structure

```
src/
  components/    Sheets and modals: JobDetailSheet, ServiceSummarySheet (report + e-signature),
                 SignaturePad (inline), ArrivalSheet (service charge, note, signature), PartsRequestSheet, BudgetRequestSheet, Findings modal
  context/       AuthContext (login), TicketContext (tickets: demo data or the portal), ThemeContext
  navigation/    AppNavigator: login, then bottom tabs per role (Home, Tickets or Routes, Notifications (demo mode only), Profile)
  screens/
    auth/          Splash, Login
    support/       Create Ticket, Ticket Detail
    branchmanager/ Ticket Detail (approve, escalate, hold, assign FSE)
    fse/           Ticket Detail (start, arrive, done or pending)
    tabs/          Home, Tickets, FSE Home, Routes, Notifications, Profile, roleConfig
  utils/         portal.js (portal link and status mapping), ticketUtils.js (status labels and colors)
  theme.js       Design tokens (colors, spacing, radius, shadow)
docs/            Project docs and mockups
scripts/         Icon and logo generation
```

## Outside services

| Service | Used for | Where |
|---|---|---|
| ES Print portal (Support Scheduler) | Login, My Jobs, job status (portal mode) | `src/utils/portal.js` |
| ES Print portal (client e-sign) | Emailing the client a link to sign the service report, keeping the signature (portal mode) | `src/components/ServiceSummarySheet.js` |
| esign-server (Vercel) | The same, in the demo without a portal only | `src/components/ServiceSummarySheet.js` |
| Expo / EAS | Builds and over-the-air updates | `app.json`, `eas.json` |

## Tech stack

Expo SDK 58, React Native 0.88, React Navigation (stack + bottom tabs), Context API, expo-location (GPS), expo-print and expo-sharing (service report PDF), AsyncStorage (profile, duty status, theme).
