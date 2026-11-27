# Changelog

Newest first. Add a line with every change to the app (and to the portal pieces the app depends on).

## 2026-11-27

- **Decision:** Support, Branch Manager and FSE all use the app (not FSE only). Recorded in `NETSUITE_INTEGRATION_PLAN.md` with options A and B.
- **Mockup:** `docs/mockups/app-roles-mockup.html`, the app's 6 key screens for the 3 roles connected to the portal (option A), in the app's current design.

## 2026-11-26

- **Other departments:** a portal account without Scheduler access (and not a programmer or super admin) is not let in: the login screen says "This app is for the Support Scheduler team…" and the portal session is closed. The role line no longer falls back to "Field Service Engineer" ("Scheduler user" instead).
- **Who signed in (portal mode):** the home screen shows the person's role from the portal (their Scheduler role, e.g. "Senior FSE", "Service Manager"; else "Programmer" / "Super Admin"). Anyone with Scheduler access gets the field view of their own jobs. Someone without Scheduler access sees "You don't have access to the Support Scheduler…" instead of being sent back to the login screen.
- **Portal side:** `my-jobs` answers 403 (`noAccess`) when signed in without Scheduler access, 401 only when not signed in (portal commit `72c71aec`; on staging as `fc49c5fc`).
- **Fixes from the staging test (portal mode):**
  - The portal session is renewed before a call once it is over 25 minutes old; when the portal ends it (over an hour unused), the app returns to the login screen with "Your session ended. Please sign in again."
  - A status change the portal did not accept (no signal, session ended) is kept on the phone and sent again on pull-to-refresh or the next sign-in.
  - An FSE whose name is not on the Scheduler staff list sees why My Jobs is empty.
  - First sign-in with a shared default password tells the FSE to set a password on the portal website first.
  - "Remember me" keeps the email (never the password); "Forgot Password?" opens the portal's login page (demo mode: shows the demo password).
- **Portal connection** (branch `feat/portal-integration`): with `EXPO_PUBLIC_PORTAL_URL` set, the app signs in with the portal account, loads My Jobs from the Support Scheduler and sends status changes back. Without it, demo mode is unchanged.
- **Portal side** (portal repo, branch `mobile-api`, commit `fc1f10fa`): new `/api/scheduler/my-jobs` (GET own jobs, PATCH status and note). Put on staging (`sandbox`, commit `a168beac`), deployed by hand on Render (succeeded 2:16 PM; `my-jobs` answers "Unauthorized" without login, as expected). Not on production.
- **FSE home:** pull down to refresh; the left column shows the job's day ("Today", "Sep 16") instead of a made-up time; the fixed "Senior Field Tech • Dallas Zone B" title and the fake SLA are gone.
- **Onsite checklist:** the Job Ticket # is filled from the NetSuite case number.
- **Login:** Quick Login buttons are hidden in portal mode.
- **Docs:** README rewritten; added `docs/SETUP.md`, `docs/APP_FLOW.md`, this changelog, `.env.example`; `NETSUITE_INTEGRATION_PLAN.md` rewritten for the portal route; portal-integration mockup in `docs/mockups/`.
- **Docs:** SETUP notes that staging does not deploy on push (Manual Deploy on Render).
- **Dev tools:** graphify knowledge graph (`graphify-out/`); Android emulator `TechSupport_Phone` set up on the dev PC.

## 2026-10 (from git history)

- 2026-10-13: Phone support flow; scan line removed; light mode by default; service type selection (phone support or onsite) in the job sheet.
- 2026-10-05/06: New app icon (Tech support logo), splash and login screen redesign; light mode forced as default.
- 2026-10-03: Client e-signature by email (esign server on Vercel with Brevo and Upstash).

## 2026-09 (from git history)

- 2026-09-24/25: FSE flow improvements; pending parts in the request sheet; parts and backup parts in one list; contact person on cards; signature in the print preview (Sign & Print); several signature pad fixes for Android.
