# Changelog

Newest first. Add a line with every change to the app (and to the portal pieces the app depends on).

## 2026-11-28

- **🔒 Close NetSuite case in the app (portal mode),** as on the web Scheduler: for the approved closers only (a NetSuite close token in the portal), on any open case's ticket (FSE, Support and Branch Manager screens). On a ticket that is done it asks "Done here. Close the NetSuite case too?". A confirm comes first; the portal sets the case's Service Manager Status to CLOSED with the closer's own token, logs it, and emails nobody (the same `POST /api/scheduler/netsuite-cases` as the web). Refused while viewing as someone. Needs the portal's `me.canCloseCase` on `/api/scheduler/team` (portal branch `mobile-api`); on staging it also needs the NetSuite sandbox set up for closing (see `NETSUITE_INTEGRATION_PLAN.md`).
- **New Ticket (Support): NetSuite cases listed while typing,** as on the web Scheduler's ticket form: type 2 or more digits of the NetSuite # and the matching cases show under it (case #, Service Status, branch, client, technician); tapping one fills client, location, machine, serial, branch and the Phone / Remote type. *Find* still works for one exact number. Needs the portal's new `/api/scheduler/team?q=`: deployed to staging 11:33 (`5848ef26`), but staging has no Scheduler NetSuite connection yet ("NetSuite lookup is not set up on this server"), so the list stayed empty there until the NetSuite sandbox settings were added on Render (done ~12:30, see `NETSUITE_INTEGRATION_PLAN.md`). **Tested 13:04 on staging:** typing 285 lists 2859, 2858… and tapping 2859 fills client, location, machine, serial and branch. Sent to the APKs as update `01a2208c` (with Close NetSuite case), checked: has the staging address, and the emulator's APK downloaded it.

## 2026-11-27

- **Bottom tabs instead of the side menu** (like Instagram or TikTok): Home, Tickets (Routes for FSEs) and Profile sit at the bottom of every screen; the ☰ buttons are gone. *View as…* moved to Profile (Branch Managers), and its "Viewing as … · Exit" strip now sits just above the tabs. Sent to the test APK as an auto-update (no reinstall). Metro now ignores Android build folders (`metro.config.js`): after an APK build their ~35,000 files hung the dev server.
- **Auto-update for the test APK:** the app is now the Expo project `@muckfaru/techsupportapp` (the owner's account; before: `jaloyflorendo`), with EAS Update on channel `main`. Phones get code changes on their own (on the next opening after the download); native changes still need a new APK. Steps in `docs/SETUP.md`. Checked on the emulator: the APK downloads an update on one opening and runs it on the next.
- **Update without a portal address (caught before any tester had the APK):** the first test update (`01a21b8a…`) was published with `--environment`, which skips `.env`, so it had no portal address and would have opened demo data. Fixed 13:47 by storing `EXPO_PUBLIC_PORTAL_URL` (staging) in the Expo project's *preview* environment and publishing again (`01a21b8b…`, checked: has the address). Phones take the newest update, so the first one is never used.
- **Profile › About** shows which version the phone runs (APK build time, or the date of the auto-update), for testers' reports.
- **Test APK for Android** (no Expo account needed): built on this PC with `expo prebuild` + Gradle, pointing at staging; steps in `docs/SETUP.md`. `/android` and `/ios` are git-ignored (made by prebuild).
- **Routes (FSE):** the made-up demo text ("Dallas Zone B", "Est. travel time: 48 mins") is gone. Open jobs are listed earliest day first with their day, and an arrow on each stop opens Google Maps with directions from where the phone is.
- **Notifications hidden in portal mode** (Support and Branch Manager menu): it was always empty there, because the portal does not send notifications and its jobs carry no update history. Push notifications stay an open decision in `NETSUITE_INTEGRATION_PLAN.md`.
- **Slow sign-in:** after 5 seconds the login screen says "Still signing in… The server may be waking up or the signal is weak. This can take up to a minute." (staging sleeps after 15 minutes unused on Render's free plan).
- **Stay signed in (portal mode):** closing the app (or Android closing it) no longer means signing in again. The phone keeps who is signed in (never the password); on opening, the app asks the portal whether the session still lives and goes straight to Home, or back to the login screen with "Your session ended" when the portal ended it (60 minutes unused: the portal's rule, unchanged). Without signal, or while the portal is waking up, it opens on the last screens and the portal checks on the next call. Log Out clears it.
- **No internet (portal mode):** a status change kept on the phone is now sent by itself when the app comes back to the screen and every minute while any wait (before: only on pull-to-refresh or sign-in). A save made while older ones were sending is no longer dropped. Without signal the app says "No internet connection. Check your signal or Wi-Fi and try again." instead of "Network request failed".
- **Home (Support and Branch Manager, portal mode):** the day strip always shows today and the next 6 days (an empty day shows 0); *Upcoming* now means tickets on a later day (before it counted demo approval statuses and was always 0 on the portal).
- **View as (portal mode, Branch Managers and programmers):** menu › *View as…* › pick one of your people (search by name or branch) to see the app the way they see it: an FSE's own jobs and FSE screens, or a Hotline Support / Service Coordinator's Support screens. View only: saving, status changes, new tickets, parts and budget requests are refused ("View only"). A dark bar at the bottom shows who you are viewing, with *Exit*. Managers and BSMs are not in the list (their screens follow their portal branch scope). No portal change: it uses the jobs the manager already sees.
- **Day strip on the Support and Branch Manager home (portal mode):** a row of days (All, …, Nov 26, Today) above the filters; tap a day to see that day's clients, with the count per day. Opens on Today when there is work today. A multi-day Installation shows on every day it covers and its card reads "Nov 25–28". Hidden in demo mode (demo tickets have no dates).
- **Staging test data copied** (10:10): 20 branches, 135 staff, 118 jobs (from 2026-09-28), Scheduler access for 140 people; clients masked. Run during office hours with the user's go (production read took 4.6 s, read-only). Testers can sign in to staging with their portal account now.
- **NetSuite case status (portal mode):** each ticket shows its NetSuite case status under the NetSuite # on the detail screen ("NetSuite: Onsite Support · Service Done", or "🔒 Closed in NetSuite"), and a 🔒 on the list cards when the case is closed in NetSuite. Read through the portal (`/api/scheduler/netsuite-cases?status=`, the same call the web Scheduler makes; no portal change). If the portal can't reach NetSuite, tickets show without it.
- **Decision:** the app does not connect to NetSuite directly; everything goes through the portal (tokens stay on the server, the portal's permissions apply, one writer). Recorded in `NETSUITE_INTEGRATION_PLAN.md`.
- **Option A built (portal mode):** after login the portal says which screens a person gets (`/api/scheduler/team`): job editors → Branch Manager, Hotline Staff and Service Coordinators → Support, everyone else → FSE.
  - **Support:** sees every branch's tickets; *New Ticket* starts from a NetSuite case number (Find fills client, address, machine, serial) and saves a Phone or Remote Support ticket assigned to themself, as Pending or straight to Successful ("Solved by phone"). On their own ticket: *Solved → Successful* or *Needs onsite visit* (Proceed to Onsite, note required).
  - **Branch Manager:** sees their branches' tickets; *Open onsite ticket for an FSE* on a call marked Proceed to Onsite (same NetSuite #, client and machine), *Move or reassign* a Pending ticket; the FSE list shows who is free, busy or on leave that day.
  - Portal mode shows the Scheduler's own status words and colours (Pending, Ongoing, Proceed to Onsite, Successful, Cancelled). Cancelled jobs are no longer shown as closed.
  - Home screens show the ticket's day instead of a creation time, and the role from the portal.
- **Portal side** (branch `mobile-api`, on staging as `cf794a88`, `5eed08a5`, `caa745bf`, deployed on Render 09:45; `team` answers "Unauthorized" without login, as expected): `/api/scheduler/team`; `scripts/scheduler-sandbox-clone.mjs` (masked copy of Scheduler data for testers). Staging's jobs table was missing `end_date`, which made My Jobs fail there; the column was added.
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
