# Portal Integration Plan
## ES Print Tech Support Mobile App

*Updated 2026-11-26. This replaces the earlier plan for a separate Node/Express server that talked to NetSuite directly. Reading the portal (`esprint-portal`) showed that its Support Scheduler already does the scheduling and the NetSuite link, so the app plugs into the portal instead.*

---

## Summary

- **The app is the Field Service Engineer's tool in the field.** Managers keep scheduling in the portal's Support Scheduler.
- **The app talks only to the portal.** The portal already talks to NetSuite, and NetSuite tokens never reach a phone.
- **No new server.** The portal's backend (Next.js on AWS Amplify, PostgreSQL on RDS, Cognito) is the hub.
- **Ticket number = the NetSuite case number** (`jt_no` on the Scheduler job).

```
Service Manager / BSM ──► Support Scheduler (portal web) ──► Portal backend ◄──► NetSuite
                                                               ▲      │        (case status,
                                                status, note   │      │ my jobs  Close Case)
                                                               │      ▼
                                                        TechSupport App (FSE)
```

---

## How the Scheduler works (from the portal code)

| Fact | Where |
|---|---|
| Jobs live in `scheduler.jobs` in the portal's database, linked to an existing NetSuite support case by `jt_no`. The portal does not create cases | `modules/scheduler/types.ts`, `app/api/scheduler/jobs/route.ts` |
| Jobs are created by Admin, Service Manager and BSM, or from a Chatbot "Request Onsite Repair" | `lib/rbac.ts` (`getSchedulerPermissions`), `modules/chatbot/lib/service-requests.ts` |
| Job status: `pending`, `ongoing`, `success`, `fail` (shown "Proceed to Onsite", needs a note), `cancel`, `noupdate` | `modules/scheduler/constants.ts` |
| Job type: `installation` (can span days), `onsite`, `hotline`, `remote`, `others`, `leave`, `absent` | same |
| A job has a date but no time; one job can have several FSEs (`staff_id` + `extra_staff_ids`) | `modules/scheduler/types.ts` |
| FSE roles are view-only in the portal; they see only their own tickets, matched to a staff row by name | `SchedulerClient.tsx` (`viewerStaffId`) |
| The client's concern, contact person and phone are in the **NetSuite case messages**, not on the job | Job Ticket "Report" panel, `modules/scheduler/lib/netsuite-cases.ts` |
| The portal reads case status live; approved closers close the case with their own NetSuite token | `docs/modules/SCHEDULER.md` › NetSuite close |
| **Nothing else in the Scheduler writes to NetSuite** (checked 2026-11-28 on `main` and `dev`, code and history): creating or editing a job, its status, employee, date or note stays in the portal. Close Case sets only the case's Service Manager Status to CLOSED. Data flows the other way: the ticket form copies the case into the job (autofill), and the status shown is read live from NetSuite every 5 minutes | `modules/scheduler/lib/netsuite-cases.ts` (`closeCase`, the only `netsuiteWrite` on a case), `docs/SYSTEM_MAP.md` › Data written to NetSuite |

---

## What is built (2026-11-26)

### Portal: branch `mobile-api` (worktree `C:\Users\WEB-DEV\esprint-portal-mobile`, from `dev`)

Two commits: the my-jobs API and the 403 without Scheduler access. On 2026-11-26 they were rebased onto the new `dev` (`3de0caf5`) and are now `a625b09e` and `cea38065` locally (backup tag `backup/mobile-api-72c71aec`); GitHub's `mobile-api` still has the older `fc1f10fa` / `72c71aec` until it is force-pushed. On `sandbox` as `a168beac` and `fc49c5fc`, deployed on Render. Not in `dev` or `main` yet.

**Pull request to `main` (2026-12-01):** [abemelwin/esprint-portal#28](https://github.com/abemelwin/esprint-portal/pull/28). Branch `feat/mobile-app-api` was made from `origin/main`, then the 7 `mobile-api` commits were copied onto it: my-jobs, the 403 fix, team, the sandbox clone, multi-day, `?q=` and `canCloseCase`. Locally `tsc` is clean and `npm test` passes. Merging it is the production deploy (Amplify), so it waits for Mark's go. The app's own PR is [florendojohnlloyd/TechSupportApp#1](https://github.com/florendojohnlloyd/TechSupportApp/pull/1). **Update 2026-12-08:** `main` merged in again (112 commits, merge `8f929e95`), then `d1f75397`: `/team` follows the web's #89 data limits (the Schedule page's `resolveViewerScope` / `jobEditBranches`; before, Support saw every branch, so a Hotline technician got every branch's tickets in the app but only their own on the web), and `/my-jobs` PATCH and `/team` POST / PATCH write the Audit Logs (#131: CREATE_JOB / EDIT_JOB, helpers shared with `/api/scheduler/jobs` in `modules/scheduler/lib/job-audit.ts`). Local `tsc`, the Scheduler tests and the new SQL (on a throwaway local database) pass; the PR's CI (tests, tsc) passed. Then `80019017`: `/team` POST / PATCH follow the ticket save's busy-technician rule (`openTicketBlock`, 409 with the web's message, which the app shows); the one Leave / Absent per day rule never comes up there, since `/team` neither makes nor moves a Leave / Absent. Still waits for Mark's go.

| File | Change |
|---|---|
| `app/api/scheduler/my-jobs/route.ts` | **New.** `GET`: the signed-in person's own jobs, last 30 days on. `PATCH { id, status, status_note? }`: changes only the status, the note and "last edited by" on one of their own jobs. A Proceed to Onsite note is required |
| `modules/scheduler/utils/job-staff.ts` | `staffNameKey()`: the existing name matching, moved here so the page and the API share it |
| `modules/scheduler/components/SchedulerClient.tsx` | Uses `staffNameKey()` (same behaviour) |
| `docs/modules/SCHEDULER.md` | Lists the new route |

`npx tsc --noEmit` passes. Login needs no portal change: the app uses `POST /api/auth/login` and keeps the session cookie.

### App

| File | Change |
|---|---|
| `src/utils/portal.js` | **New.** Portal URL, `portalFetch()`, status mapping, job → ticket |
| `src/context/AuthContext.js` | With a portal URL: logs in with the portal account (as FSE), logs out of the portal |
| `src/context/TicketContext.js` | With a portal URL: loads My Jobs from the portal; a status change is sent to the portal |
| `src/screens/auth/LoginScreen.js` | Hides the demo Quick Login when connected to the portal |
| `src/screens/tabs/FSEHomeScreen.js` | Pull down to refresh My Jobs; shows the job's day (jobs have no time); fake title and SLA removed |
| `src/components/JobDetailSheet.js` | Onsite checklist fills the Job Ticket # from the NetSuite# |

**Setting:** `EXPO_PUBLIC_PORTAL_URL` in `.env` (see `.env.example`). Empty = the built-in demo data, as before.

### Status mapping

| Scheduler | App | App → Scheduler |
|---|---|---|
| `pending`, `scheduled`, `noupdate` | `ASSIGNED_FSE` (shown as Pending, Scheduled, No update) | `pending` |
| `ongoing` | `ONSITE` (started, on the way, arrived) | `ongoing` |
| `fail` (Proceed to Onsite) | `SERVICE_PENDING`, note = pending reason | `fail` + note |
| `success` | `CLOSED` | `success` |
| `cancel` | `CANCELLED` | — |
| `rescheduled` (moved to another day, web only) | `CANCELLED` (shown as Rescheduled) | — |

### Field mapping

| Scheduler job | App ticket |
|---|---|
| `jt_no` | `ticketNo` ("NetSuite# 10482") |
| `customer`, `location` | `clientName`, `clientAddress` |
| `machine`, `serial_no` | `productModel`, `serialNo` |
| `type` / `type_other` | `concernType` |
| `date` (+ `end_date`) | `scheduledDate` |
| `status_note` | `concern` for now; `pendingReason` when Proceed to Onsite |

---

## Rollout

1. **On staging** (pushed and deployed by hand 2026-11-26): `sandbox` → Render `https://spmt-sandbox.onrender.com`. Render does not deploy on push: use Manual Deploy › Deploy latest commit. Staging has its own database but the **same Cognito as production**, so test logins are real accounts. Still to do: the lead's review, then `dev`.
2. **Test the app on staging:** set `EXPO_PUBLIC_PORTAL_URL` to the staging URL, sign in with an FSE account on the Android emulator and on a real Android phone and iPhone. Check: My Jobs matches the Scheduler, Start turns the chip Ongoing, Done turns it Successful, Pending with a reason turns it Proceed to Onsite.
3. **Pilot** with a few FSEs, then upload the portal change to `main`.

**Test APK (2026-11-27 12:56):** built on this PC (Gradle, 22 min; steps in `docs/SETUP.md`), points at staging, 80 MB (phones with arm64 or 32-bit arm, plus the emulator). Opens to the portal login on the emulator. Rebuilt the same day with **auto-update** on (EAS Update, Expo project `@muckfaru/techsupportapp`, channel `main`; the owner logged in with `eas login --device`), so later code fixes reach phones without a new install; that build replaces the first one, which must not be sent. Test update published and received on the emulator (13:47; the portal address now comes from the Expo project's preview environment). APK to send: `apk/TechSupport-test-2026-11-27.apk` (80 MB). **Checked on the APK 14:23** (owner's account, staging): sign-in works; stay signed in (closed and reopened, still on Home); the bottom-tabs update (`01a21bab…`) arrived on its own (Profile › About: "update Nov 27, 2:22 PM"); View as an FSE and Exit work. **Ready to send to the first testers.** Not yet tried by a real FSE or Support account (Start/Done, New Ticket).

---

## Test results (2026-11-26, staging)

| Check | Result |
|---|---|
| `my-jobs` live on staging, refuses without login (GET and PATCH) | Pass |
| App in portal mode reaches staging; a wrong login shows the portal's "Invalid email or password." | Pass |
| Quick Login hidden in portal mode; demo mode unchanged | Pass |
| Real FSE login, My Jobs, status changes showing in the Scheduler | **Not yet**: needs a real FSE account typed in by its owner |

Holes found (from the test and the portal's session code). **1–5 fixed in the app on 2026-11-26** (see docs/CHANGELOG.md); one part of #1 stays a portal decision: a phone left unused for over 60 minutes must sign in again.

| # | Hole | Effect | Fix |
|---|---|---|---|
| 1 | The portal session ends after 60 minutes without a token refresh; the browser portal refreshes on its own, the app does not | After an hour every save fails with "Unauthorized" while the app still looks signed in | App calls `/api/auth/refresh` while open and before saves; on 401 it returns to the login screen. A phone left idle over 60 minutes still has to sign in again unless the portal team allows a longer mobile session |
| 2 | A failed status save is only alerted | The Scheduler keeps the old status; the FSE may not redo it | Keep failed saves and resend them after the next sign-in or refresh |
| 3 | A person whose name is not on the Scheduler staff list gets an empty My Jobs with no reason | Looks like "no jobs" | Show "Your name is not on the Scheduler staff list" (`staffId` is null) |
| 4 | First sign-in with a shared default password answers "New password required." (so does sign-in after a Scheduler admin resets the password, portal #198, `main` only) | The FSE cannot get in from the app | **2026-12-15: a set-password step in the app** (the login screen asks for the new password and sends it to the portal's `/api/auth/set-password` with what the login gave, as the web's login page does; no portal change). Before, the app told them to use the website. Tested only against a local stand-in for the portal; not yet with a real account. Sent to phones by OTA `305f45f0` (2026-12-15). Staging and production share the sign-in (Cognito), so a password set in the app is the person's website password too. On staging (no #198) an admin reset made on production is not asked again; production's website still asks once |
| 5 | "Forgot Password?" and "Remember me" do nothing | Dead buttons | Forgot Password opens the portal's reset page; Remember me keeps the email, or is removed |
| 6 | Staging sleeps on Render's free plan | First sign-in of the day can take about a minute | Staging only; production on Amplify does not sleep |

## Known limits (next work)

| Limit | Next step |
|---|---|
| GPS, findings, fee, parts and the report are saved on the portal per job since 2026-12-12 (Service report below), in `main` since PR #28 merged (2026-12-15); the client's e-signature goes to the portal (e-sign on staging since 2026-12-11, on production since 2026-12-15 by #251; see Client e-sign) | Show the report on the web Scheduler, once the managers say what they need |
| FSEs read their own tickets' case messages on production since portal #149 (`main` 51de1b3b, 2026-12-08, `canReportOnCase`); staging has it since the 2026-12-11 update (`sandbox` `cc0b306e`, live 08:44) | Test an FSE's own ticket on staging |
| New jobs appear on pull-to-refresh, not on their own | Push notifications on assignment |
| Portal #159 (`main` 6c9b4571, 2026-12-09): the app shows a web Pending's Why pending and Next visit date and keeps them on save, but can't set them (its Pending is still `fail`). PR #28's `/my-jobs` (30 days back) and `/team` (14 days) leave out an older ticket that comes back on its visit day, and its PATCH doesn't clear the two fields on another status | In PR #28 (needs the go): also return `pending` jobs whose `next_visit_date` is today or later, clear the fields on another status, and decide whether the app's Pending should send a reason and date |
| Failed status saves are kept and resent by themselves (app reopened, every minute). GPS, findings, fee, parts and the report were lost when the app was closed or the list refreshed; since 2026-12-12 they are kept on the phone that filled them in and saved on the portal (Service report below); the jobs list and the open tickets' NetSuite messages are kept on the phone since 2026-12-08, so without signal the FSE still sees their tickets, notes and client details (APP_FLOW.md › Without internet) | Decide whether FSEs must work fully without signal |
| A phone unused for over 60 minutes must sign in again (portal idle rule) | Portal team decides whether mobile sessions may last longer |
| The web preview cannot sign in to the portal (browser blocks the cookie across sites) | Test on the emulator or a phone |
| Staging's Scheduler was the 2026-11-28 one (no carry-over, Scheduled, Reschedule, busy-technician rules, #149, #156 or #159). **Pushed 2026-12-11 (owner's go):** `main`'s Scheduler (to #170, from `main` 3dbd6174) and PR #28's current API (`feat/mobile-app-api` 654dfe7a), copied by path into `sandbox` `cc0b306e`, since `sandbox` and `main` split on Nov 6 and a full merge has 212 conflicts. Left out: the Audit Logs page (#131), the forced password change (6bc82ed5) and the e-sign (PR #151). The new columns are added by the code on first use; no migration was run by hand. **Live 08:44** after the owner's Manual Deploy on Render (the push alone did not build): the app's endpoints answer (401 without login) | Check the web Scheduler's carry-over on today, an FSE's own ticket (#149 messages, Add report) and a #159 Pending |
| Support and Branch Manager screens remain | Used by the demo data only; remove once the pilot confirms the FSE-only app |

## Decision 2026-11-27: all three roles use the app

Management: **Support, Branch Manager and FSE all use the app** (not FSE only). The app's demo workflow (Pending Approval → In Assessment → Escalated → Assigned) does not exist in the portal Scheduler, so one of these is needed:

- **A. The app follows the portal:** Support creates Scheduler jobs linked to a NetSuite #, the Branch Manager sees their branches' jobs and assigns FSE and date, the FSE works as now. Approval, Assessment and Escalate leave the app; the portal needs a few more endpoints.
- **B. The portal grows the app's steps:** add approval, assessment and escalation to the Scheduler. Larger portal change; needs the portal team.

**Chosen: A** (2026-11-27), built the way the portal already works: every Scheduler ticket keeps an employee, so Support opens a Phone Support ticket for themself; a call that needs a visit is saved *Proceed to Onsite*, and the Branch Manager opens the Onsite ticket for an FSE with the same NetSuite #. "Support" = Hotline Staff (☎ on the staff list) and Service Coordinators. No approval step. Details: docs/APP_FLOW.md › Portal mode.

Built: portal `/api/scheduler/team` (branch `mobile-api`; on `sandbox`, deployed on Render 2026-11-27 09:45); app screens for Support and Branch Manager in portal mode.

**Testing data:** testers use a copy of the production Scheduler on staging (`scripts/scheduler-sandbox-clone.mjs`): real branches, staff, dates, types, statuses, NetSuite # and machines from the last 60 days, with client names, addresses and contact details masked (the sandbox keeps no personal client data). Testers may edit, delete and add. It reads production only after 18:00 (Mon–Sat office hours are refused), and it also gives the Scheduler's people their Scheduler access on staging.

**Copied 2026-11-27 10:10** (in office hours with `--force`, approved by the user: the production read is 5 small read-only queries and took 4.6 s): 20 branches, 135 staff, 118 jobs from 2026-09-28 on, Scheduler access for 140 people. Running it again overwrites testers' changes to the copied jobs, so run it only to reset the test data.

## NetSuite through the portal (decided 2026-11-27)

The app does **not** connect to NetSuite directly: a NetSuite token on every phone could be pulled out of the app, it would skip the portal's permissions (e.g. only approved closers may Close Case), two writers could disagree, and every phone would count against NetSuite's API limits. NetSuite features come through the portal instead:

| # | Feature | Needs | Status |
|---|---|---|---|
| 1 | Case status on each ticket ("NetSuite: Onsite Support", 🔒 Closed) | Nothing: `netsuite-cases?status=` is open to everyone with Scheduler access | **Built** (app only) |
| 1b | New Ticket: cases listed while typing the NetSuite #, tap one to fill the form (as on the web ticket form) | `/api/scheduler/team?q=` (Support and Branch Managers; the web's search is for job editors only) | **Built 2026-11-28, working on staging** (13:04, NetSuite sandbox): typing 285 lists the cases, tapping one fills the form. Portal `5848ef26`; app update `01a2208c` |
| 2 | Client concern and contact from the case messages, for the FSE's own jobs | Portal `dev` 614e7a36 (2026-12-02): a technician may read the messages of their own tickets' cases | **Built in the app 2026-12-03** (FSE job sheet and ticket screen); the portal allows it on `main` since #149 (2026-12-08) |
| 3 | Close Case from the app, for approved closers | Nothing new: they already have a personal token in the portal | **Built 2026-11-28** (app + `me.canCloseCase` on `/team`, portal `mobile-api`). To try on staging: NetSuite sandbox keys, `NETSUITE_SCHED_WRITE=sandbox`, `NETSUITE_SCHED_TOKEN_KEY`, and a closer's **sandbox** token added in the staging Scheduler › Settings › NetSuite Close Access (staging has its own database, so production tokens are not there) |
| 4 | FSE findings and report written to the NetSuite case | Nothing new in the portal: the existing Add report (#149, shared "ES Portal Integration" token). Production: `NETSUITE_SCHED_REPORT_TOKEN_*` set by the key holder. Staging: `NETSUITE_SCHED_WRITE=sandbox` with a `-sb` account (the code refuses any other account there, as staging has no report token) | **Built in the app 2026-12-14 (owner's go), on phones by OTA `58e7ad34` (8:35 AM, app `5d1dce5`):** on Done the app adds the report (machine, Diagnostic, Action done, Recommendation, parts, fee, times) to the case as an internal report, kept and retried offline. **Emulator test 2026-12-14, 9 AM: blocked on staging.** OTA running, signed in as a Senior FSE (allowed): no Add report box, so nothing is sent. Cause: staging's `NETSUITE_ACCOUNT_ID` is written `…_SB1`, and the portal's `isSandboxConnection` (`modules/sales-order/lib/netsuite.ts`, same on `main`) only accepts `…-sb1`, so with `NETSUITE_SCHED_WRITE=sandbox` the write target is still off. Staging reads cases from the same sandbox account (`NETSUITE_SCHED_ACCOUNT_ID`), so the case numbers match once writes are on. Fix: write the id as `…-sb1` in Render (same account; the portal builds the same realm and URL), or make the check accept `_SB`; either also turns on staging's Sales Order writes (sandbox only) and Close Case. **Owner rewrote it as `…-SB1` (Render deploy live 9:07 AM): Add report box shows.** Done on JONHIL #3251 (emulator, "TEST Claude - safe to delete", 9:11 AM): the app sent the report at once; the portal answered "The portal's NetSuite reports access no longer works" (NetSuite refused the login): sandbox writes sign with `NETSUITE_TOKEN_ID` / `NETSUITE_TOKEN_SECRET` (with `NETSUITE_CONSUMER_KEY`), and staging has neither. Owner added `NETSUITE_TOKEN_ID` / `_SECRET` (deploy live 9:55 AM). Done on K-WORKZ #5339 (9:58 AM): NetSuite took the login and refused the write: "This case cannot be edited because it was closed 30 or more days ago" (a NetSuite rule; the app showed it once). The test FSE's staging tickets all have old closed sandbox cases. **Passed 10:17 AM:** a staging ticket for the test FSE on open sandbox case 5514 (made on the web, Location "TEST Claude - safe to delete"), Done on the emulator: the case got "Report by Testing 2 (via Portal): Service report (FSE app, Done)" with machine, Diagnostic, Action done, Recommendation, fee and Done time; no alert. NetSuite shows the author as the owner of the token copied from `.env.local` (a person's sandbox token, not the shared "ES Portal Integration" one production would use). Not yet seen on a real phone. **Service Report fields (owner, 2026-12-14):** the owner wants the findings in the case's Service Report subtab and System Information, not only a message: the same PATCH now also sets `custevent_es_diagnostic_done`, `custevent_es_action_done`, `custevent_es_recommendation` (ids from the sandbox case form), portal PR #28 `9a5ef759`, staging `8cf7525e` (live 10:39 AM), app OTA `f48990a7`. **Passed 10:45 AM** on the emulator against staging: sandbox case 5514's Service Report subtab shows the three findings, and System Notes list "Set Diagnostic Done / Action Done / Recommendation" (REST Web Services; NetSuite shows long text there as "New: N Chars", not the words). **Real phone 11:10 AM:** passed too (Diagnostic and Action set; an empty Recommendation leaves the case's earlier one). **Fixed 2026-12-15:** the app sends an empty Recommendation and the portal clears the field (PR #239, merged `e6495e6d`; staging `c8fb09ee`); no fee line without a fee (OTA `ef3a4bf9`). Production must have the same fields. Service Status: see #5. Not yet: the signed PDF |
| 5 | Service Status updated in NetSuite when the FSE finishes | NetSuite admin and the portal team; whether it should be automatic | **Decided 2026-12-15 (owner): on Done only.** The app's Done sets the case's Service Status (`custevent16`) in the same write as the Done report, by how the FSE finished (owner, 2026-12-15): Onsite "Service Done" (any job type); by Phone Support, a Remote Support job "L2 Done" and any other "L1 Done"; a job with no service type goes by its type. Pending, Start and Needs onsite visit leave it. Portal PR #243 `05d7305c` (`DONE_SERVICE_STATUS`, write gate allows `custevent16`; if NetSuite refuses the field, the report still goes without it; `tsc` clean, 362 pass), merged into `main` as `356007e1` (owner's go); staging `sandbox` `e4c869d2` (live 11:11 AM); app `aa5f746` and `b644420`, OTAs `305f45f0` and `529f36b2`. **Seen on the emulator against staging (11:34 AM):** sandbox case 5514 (an Installation job resolved by Phone Support) went from Pending Service to L1 Done. After the rule fix (`324d6b2`, OTA `8323ef3c`), at 12:22 PM a Phone Support job the FSE took Onsite set it to Service Done, and at 12:30 PM a Remote Support job resolved with the Phone Support button set it to L2 Done. All three are seen on staging. List ids read on the sandbox case form (Service Done 2, L1 Done 5, L2 Done 6; the sandbox list has no "Scheduled" or "Ongoing"); check production's before the app moves there |

**Which NetSuite staging reads (2026-11-28):** the Scheduler's NetSuite connection (`NETSUITE_SCHED_*`) is the production account by design (read-only SuiteQL; closing cases is off). Staging uses whatever account its Render settings name. The owner wants the **NetSuite sandbox** for testing: check the host of a case's *Open in NetSuite* link on staging (a sandbox account has `-sb1` in it) before testers use the lookups. Reads change nothing in NetSuite; any write (features 3–5) must be tried on the sandbox first.

**Found 2026-11-28 11:35:** staging has **no** Scheduler NetSuite connection: the app's Find answers "NetSuite lookup is not set up on this server" (so the list while typing stays empty, and the web Scheduler's NetSuite search on staging is off too). To connect it to the NetSuite **sandbox**: in Render › `spmt-sandbox` › Environment, set `NETSUITE_SCHED_ACCOUNT_ID` (the sandbox account, e.g. `1234567_SB1`), `NETSUITE_SCHED_CONSUMER_KEY`, `NETSUITE_SCHED_CONSUMER_SECRET`, `NETSUITE_SCHED_TOKEN_ID`, `NETSUITE_SCHED_TOKEN_SECRET`, from a sandbox integration and a token whose role can view Support Cases and warranty registrations. No code change: the connection follows the account in those settings. Only someone with the keys enters them (not Claude). **Done 2026-11-28 ~12:30:** the owner copied the portal's NetSuite **sandbox** connection (Amplify's `NETSUITE_ACCOUNT_ID` / `NETSUITE_CONSUMER_*` / `NETSUITE_TOKEN_*`, not the production `NETSUITE_SCHED_*`) into staging's `NETSUITE_SCHED_*` and `NETSUITE_*`, added `NETSUITE_SCHED_WRITE=sandbox` and a generated `NETSUITE_SCHED_TOKEN_KEY`; deployed with portal `8b494ee0`.

## Add report and Close Case after portal #149 (2026-12-08)

Portal #149 (`main` 51de1b3b) lets technicians read their own tickets' case messages and add an internal report to the case (the web Report panel's ✍️ Add report: NetSuite's reply with Internal only on, never sent to the customer, written with the shared "ES Portal Integration" token and "Report by <name> (via Portal):" in front; off in production until `NETSUITE_SCHED_REPORT_TOKEN_*` is set). Close Case became job ticket editors only, and writes the closer's name to the case field "Portal Closed By".

- PR #28: `main` merged in again (`33ae97b1`), then `654dfe7a`: `/team`'s `me.canCloseCase` is now editor **and** token (it was token only, so a Support user with a token would have seen Close and got a 403), and `me.canAddReports` says whether to offer Add report (as the web page: `canAddCaseReports` and the shared token set). tsc clean, 227 tests pass.
- **PR #28 merged into `main` (owner's go, 2026-12-15): squash `ac220dbe`.** Before it, `main` merged in (`afd398ba`): #233's one-token writes kept with the app's Service Report fields (`withBackupToken` passes them), the write gate's `case-report` purpose allows the three `custevent_es_*` fields (tested; `tsc` clean, 361 pass), and the Audit Logs keep main's Pending reason and Next visit date. Production gets it with the next `main` deploy; the app still points at staging.
- PR #151 (e-sign): #28 merged in (`a12e4bcd`); the audit action lists of #149 and #151 kept side by side. tsc clean, 232 tests pass.
- App: ✍️ Add report box above the NetSuite Messages (FSE ticket, FSE job sheet, Branch Manager ticket) for people the portal allows; a report from the portal is tagged "Outgoing · <name> (via Portal)" without the lead, as the web.

## Client e-sign (started 2026-12-08)

Decided: the e-sign runs on the portal's own AWS, with the email of the first demo (Lloyd's), and nothing about it on the portal dashboard. Built on portal branch `feat/scheduler-esign` (commit `080570ce`), pull request [#151](https://github.com/abemelwin/esprint-portal/pull/151) stacked on PR #28 (merge #28 first, then retarget #151 to `main`) (it reuses the app's caller check, moved to `modules/scheduler/lib/app-viewer.ts`):

- `POST /api/scheduler/sign-requests` (FSE, own ticket): emails the client through SES from the portal's existing sender (`CHATBOT_EMAIL_FROM`, the one the chatbot codes use; the owner approved it on 2026-12-08) with a link to `/sign/<token>`. The link works once and for 72 hours; a new request ends the older one; a signed ticket or a resend within a minute is refused. Only the token's SHA-256 is stored (`scheduler.sign_requests`, migration 155; **2026-12-11:** `main` now has its own 155 (Checks), so the file must become 159 before #151 merges, and #151 conflicts with `main` in `app/api/scheduler/jobs/route.ts` and `lib/audit.ts`; PR #28 in `jobs/route.ts`. Both wait for the go).
- `/sign/<token>`: public page (no login, not on the dashboard, kept out of search engines): the service details, a signature pad, the signer's name, Undo and Confirm. `POST /api/sign/<token>` saves the PNG in S3 (`scheduler/signatures/`).
- `GET /api/scheduler/sign-requests?job_id=`: the app's 30-second check; returns the signature once signed.
- Audit Logs: SEND_SIGN_REQUEST, CLIENT_SIGNED_REPORT.

Verified 2026-12-08: portal `tsc`, all tests (new `tests/scheduler-sign-request.test.mjs`; `/api/sign/[token]` added to the route-guard test's public list with its reason), the database functions on a throwaway local database, and the page states (open, signed, expired, wrong link) at 390 px with email and S3 switched off. Not yet: a real email and S3 save on staging, the signed report PDF on the NetSuite case (a new NetSuite write target, needs the go), and "✓ Signed" on the web Scheduler (not decided).

**2026-12-11, tested on a phone against staging:** #151 is not on staging, so *Send Email* got a bare 404 and the app showed "Portal error 404". The app now says "Client e-sign by email isn't on this server yet" for a 404 without a portal message (the e-sign's own "Job not found" 404 still shows as it is); sent to phones by OTA `76e9e2dc` (2026-12-11). Putting #151 on staging (a Render build, its migration on the staging database, and the email sender and S3 settings there) waits for the owner's go.

**2026-12-11, owner's go, pushed to staging:** portal `sandbox` `ae538371` has the e-sign, cherry-picked from `080570ce` (not the whole PR: `sandbox` and `main` have split). Left out what `sandbox` lacks: the Audit Logs page's action list (`lib/audit-actions.ts`), `docs/modules/scheduler/OVERVIEW.md` and the test (no test setup there; it passed with `main`'s loader, 5 of 5). `tsc` clean. `scheduler.sign_requests` is made by the code on first use, so no migration is run by hand. No NetSuite write. **Live on staging 2026-12-11 3:22 PM** (Manual Deploy at 3:17 PM in the owner's Render session, on the owner's go; one Render build). Checked: `POST /api/sign/x` answers JSON "This link is not valid." (before: the HTML 404 page); `/sign/<wrong link>` opens without a login and says the link is not valid (noindex); `GET /api/scheduler/sign-requests` asks for a login (401). Staging's Render settings, names only: `NEXT_PUBLIC_APP_URL` = `https://spmt-sandbox.onrender.com` (the email's link, right), `S3_ENDPOINT`/`S3_BUCKET`/`S3_REGION` present, **`CHATBOT_EMAIL_FROM` missing** (no secret files either); AWS keys not checked (the browser hid them). **So the email cannot go out yet:** *Send Email* answers "The email could not be sent. Check the address and try again." (502; the link is ended at once). To finish: the owner adds `CHATBOT_EMAIL_FROM` and, if missing, AWS keys allowed to send through SES (`ses:SendEmail`), then *Save, rebuild, and deploy* (the build also brings the guard fix below); then a test from a phone to the tester's own email. There is no production sender to copy: the owner saw no `CHATBOT_EMAIL_FROM` or `CHATBOT_SES_REGION` in production's Amplify environment variables (2026-12-11). Any address on `esprintmedia.com` will do, since the portal's SYSTEM_DOCS say the whole domain is verified in SES (DKIM, 2026-11-25) with production access since 2026-12-02 (any recipient); the region defaults to ap-southeast-1. Production needs a sender too before PR #151's e-sign can email there.

**2026-12-11 3:28 PM, phone test on staging:** *Send Email* failed (no sender), and trying again within a minute said "An email was just sent. Wait a minute before sending again." although nothing went out: the one-minute guard counted the failed request (its link is ended at once). So the database part works on staging (the table was made, the request saved). **Fixed in the portal (owner's go):** the guard counts only a link still open, on `sandbox` `1985a393` and PR #151 `ac735378`; `tsc` clean on both, PR #151's tests 232 pass. Not on staging until the next Render build: best together with the sender, as one *Save, rebuild, and deploy*.

**2026-12-12, owner's request:** the client's email and `/sign` page list the FSE's Diagnostic and Recommendation around the Action done (the FSM document's service report: diagnostic, action done, recommendation); before, only the Action. Portal change in PR #151's `modules/scheduler/utils/sign-request.ts` (`diagnostic`, `recommendation` in the details, 500 characters each like the rest); test updated, 5 of 5 pass, `tsc` clean; PR #151 `b02bf838`. The app sends both with *Send Email*. **Owner's go:** staging `sandbox` `c8c60580` (cherry-pick without the test and OVERVIEW, which `sandbox` lacks; `tsc` clean), Render deploy by hand, live 2:10 PM; app OTA `c4c866f5` (2:07 PM). Not yet seen in a real email.

**2026-12-15, staging rebuilt; e-sign to `main` (owner's go):**
- **Staging rebuild:** the owner rebuilt staging `sandbox` as `main` #247 plus the client e-sign (`82cf1a06`). Its migration is named 170 there. It went live at 4:10 PM after a Manual Deploy.
- **The app still works on it:** everything else the app uses is on `main`: the mobile API (#28), the empty Recommendation (#239) and the Done's Service Status (#243). Checked on the emulator, view only: Home, a test ticket, and a done job's Service Summary.
- **E-sign rebuilt for `main`:** the owner said to put the e-sign in the portal batch. It is rebuilt on current `main` as portal branch `feat/scheduler-esign-main` `a78f11b5`. That is a local commit in folder `esprint-portal-esign`, not pushed. It has staging's e-sign code plus #151's test and docs.
- **Migration 173:** 170 is now dev's `170_machine_trade_in_recert.sql`. The SQL is IF NOT EXISTS, so staging running it again under the new name changes nothing.
- **Checks:** `tsc` clean. 386 tests pass and 32 are skipped (none of them e-sign). The e-sign and route-guard tests pass, 9 of 9.
- **Live on production 6:35 PM (owner's go):**
  - Portal PR #251, squash `5e6e233b`, has the same e-sign code as `a78f11b5`. #151 is closed as superseded, and the `esprint-portal-esign` folder is removed.
  - The overall portal session ran a smoke test. `/sign/<wrong link>` shows the "not valid" page, `POST /api/sign/<wrong link>` answers 404, and `GET /api/scheduler/sign-requests` without a login answers 401.
  - The app still talks only to staging.
- **Production email:** production also needs an email sender before the e-sign can email there: `CHATBOT_EMAIL_FROM` and AWS keys allowed to send through SES, in Amplify. Both were missing on 2026-12-11 and are still needed. The key holder sets them before the app moves to production.
- **Not yet:** the signed PDF.

## The FSE flow follows the FSM process document (2026-12-09)

The requesters' document "Fsm App For Technical" (`fsm.app.process.docx`, shared by the app owner on 2026-12-08) is the FSE flow they want. It has 16 steps on the app's demo screens: ticket preview with Accept, the requirements checklist (job ticket, accounting approval, budget request, backup parts), start, arrival with the service fee, service details (done or pending, parts used, location, activity logs), the service report (diagnostic, action done, recommendation), the client e-sign, and the summary. In the document, NetSuite is the source of the ticket data, budget requests and backup parts are NetSuite Requisitions, and the accounting approval is read from NetSuite. The Scheduler is not mentioned.

- **Direction (app owner, 2026-12-09):** keep this plan (the app talks only to the portal) and follow the document's flow. **Login stays the portal account** (decided).
- **Words (done in the app, 2026-12-09):** the whole app (FSE, Support, Branch Manager) uses the document's words, filters and badges instead of the web Scheduler's (APP_FLOW.md › Portal mode). The NetSuite messages and Add report stay under the Concern (owner).
- **What it changes:** in portal mode only a status and its note reached the portal. Since 2026-12-12 the location, service fee, findings and report, parts and budget are saved on the portal per job as the app's service report (Service report below), not yet in NetSuite. Each step needs a place in the portal or in NetSuite, through new portal endpoints.
- **Ticket list:** the Scheduler's New Ticket copies the NetSuite case's Assigned To as the employee (`JobModal` › `applyCase`), and the app lists Scheduler tickets. A case assigned only in NetSuite, or reassigned there later, does not reach the app. **Answered 2026-12-09: they create tickets in NetSuite only, not in the Scheduler.** So the app's list has to come from the NetSuite cases assigned to the FSE (through the portal), not from Scheduler tickets.
- **Tokens:** a Scheduler admin adds a person's own NetSuite token in Scheduler › Settings › NetSuite Close Access (NetSuite: Setup › Users/Roles › Access Tokens › New, application "ESprint Portal Integration"). It unlocks Close Case for job ticket editors only. An FSE's Add report needs the shared report token, a hosting setting (`NETSUITE_SCHED_REPORT_TOKEN_ID` / `_SECRET`). New writes need new portal code first. Tokens should use a limited role, never Administrator.
- **Looked up in NetSuite production on 2026-12-09** (read only, setup pages; the app owner's team has full access):
  - Accounting Approval: a checkbox on the case (`custevent2`), next to Accounting Status (`custevent_avc_accountingnotes`: Remote only, Remote and Onsite, Hold, Proceed, Machine Installation, Cancel Service, Cancel Ticket) and Accounting Notes (`custevent19`). **Read by the app since 2026-12-14 (owner: no onsite before it):** the portal's case statuses return it as `accountingApproved` (PR #28 `157d9c9c`, staging `18a61b07`), and the onsite checklist uses it instead of the FSE's tick (app `47dea6e`, OTA `cc289fce`). Production: every open case AR has not ticked blocks onsite once this is live.
  - The FSE's status: Service Status (`custevent16`, list "FSE Service Status": Scheduled, Ongoing, Pending Service, Service Done, Cancel Service, Reschedule Service, No Update, L1 Done, L2 Done, Proceed for L3). The Scheduler already reads it. Since 2026-12-15 the app's Done writes it (owner's go; NetSuite through the portal, #5); Start and Pending leave it.
  - Diagnostic: Cause Type (`custevent5`: Defective Part, Normal Wear & Tear, Negligence).
  - Requisitions: the Requisition transaction is in heavy use (about 26,500). How a budget request is told apart from backup parts is not known yet.
  - "SR2" shows in customer payment memos next to a number ("SR2 3412"), so it looks like the numbered service receipt or report the service fee is paid against. To confirm.
  - Service fee: no separate record found; those payments are the only trace. To confirm.
  - No case field holds a visit date; the case has only Assigned To.
- **Looked up in the NetSuite sandbox on 2026-12-11** (read only: Records Catalog, the case's custom fields, and 2 cases; field names only, no client data kept), for the FSM document's concern, contact person and phone on the FSE's ticket:
  - The intake message (the case's first message, from the customer) uses the template `AE:`, `Date:`, `Company:`, `Location:`, `Contact Person:`, `Contact number:`, `Machine:`, `Concern:`. Not every case has it: one of the two cases had only free text (the concern) in its first message.
  - The case's standard **Phone** (`phone`) was filled on both cases; on one it was the intake's Contact number. **Email(s)** held ES Print staff addresses, not the client's. The standard **Contact** (`contact`) was not on the case form. **Subject** (`title`) is the support level (L3, OCULAR), not the concern; **ES Case Issues** (`custevent1`) is a category list (e.g. OCULAR SITE).
  - The Warranty Registration (`customrecord_wrm_warrantyreg`) has Customer, New Address and Ship To Address, but no contact, phone or concern.
  - The Scheduler job has no concern, contact or phone field either (`modules/scheduler/types.ts`); only its date is there.
  - **Decided (owner, 2026-12-11): the app reads them from the intake itself**, with no portal change (`intakeOf` in `src/utils/portal.js`; free text: the client's first message). Seen working on the emulator against staging (viewing as an FSE); sent to phones by OTA `2fd918bb` (2026-12-11). Not yet: the case's **Phone** field (needs the portal to send it), and the Support and Branch Manager lists, which get them only once a ticket is opened.

## Service report (2026-12-12)

Found on the emulator (owner): a ticket closed on a phone showed an empty service summary on another device. Only the status reached the portal; the findings, fee, arrival, GPS, parts, checklist and the ticket's notes lived in the app's memory, lost on other devices and after a refresh on the same phone, and *Send Email* could send the client an empty report to sign.

- **App, OTA `87aafd07` (11:02 AM):** the details are kept on the phone per person and put back after every load; *Send Email* refuses a report with no Action.
- **Portal (owner's go), PR #28 `77b67f8c`:** `PATCH /api/scheduler/my-jobs` takes `{ id, report }` (alone or with a status) from an FSE on the job and merges the report's fields into `scheduler.service_reports` (migration 164, also made at runtime; one row per job, newest save of a field wins). `/my-jobs` and `/team` return it with each job as `service_report`. Only the app's report fields are kept (`modules/scheduler/utils/service-report.ts`: checklist, Ongoing/Arrival/Done times and GPS, fee, findings, parts, e-sign request id, notes), with size limits; tested (3 tests; full suite 230 pass). Not in the Audit Logs (saved at every step; the row keeps who saved last). The job itself still keeps only its status. On staging: `sandbox` `9bcff417` (cherry-pick; `tsc` clean), live 11:13 AM (Render deploy by hand, owner's go).
- **App, OTA `4702709a`:** sends what changed at once (and again with each load and every minute while any wait; kept on the phone without signal), and reads `service_report` back, so every phone and the Support and Branch Manager screens show the same summary. A copy kept before this sends everything once. A 4xx (not on the job, a portal without reports, e.g. production until PR #28 merges) keeps it on that phone only.
- **Not yet:** the web Scheduler does not show the report; production gets it when PR #28 merges.

## Web version in the portal (2026-12-15; live on production 2026-12-16)

- **Decided (owner):** the portal version is this app built for the web (`npx expo export --platform web`), served from the portal's own address under `/fse`, so it shares the portal's login cookie with no CORS. It gets **its own card on the portal dashboard** (owner's choice over a button inside the Support Scheduler card).
- **Local test (2026-12-15):** the web build on `http://localhost:8090` with `/api` passed to staging, signed in with a Scheduler Admin account: Manager Home, job pages and View as (FSE Home, Done and Onsite job pages) work on a laptop and at phone width. Two rounds of web fixes followed in the app the same day (see docs/CHANGELOG.md: address per screen, 640 px column, date fields, messages, Refresh, locations, report escaping, e-sign check limit, amounts…), committed as `feefcd4` on `feat/portal-integration` (pushed; no OTA, not yet tried on a phone).
- **Found in the portal:** its `SessionKeepAlive` (every portal page) signs everyone out when localStorage `esprint_last_activity` is 60 minutes old. The app now sets that mark on the person's own input, as portal pages do, so an open portal tab does not sign the FSE out of the app.
- **Portal study (2026-12-15, read only):** not a portal module yet (`origin/main` has no `/fse` page or card). What it needs:
  - **Sign-in:** today `/fse` would show the app's own login. On the web the app must ask `/api/scheduler/team` who is signed in on every open (`/team` must also return the email, which it does not today) and never reuse a sign-in saved in the browser for someone else (shared PCs).
  - **Idle rule:** the activity mark is done (`feefcd4`). Still needed on the web: end the session once the mark is 60 minutes old, because an open signature check renews the session by itself.
  - **Serving:** a route handler `app/fse/[[...path]]/route.ts` returns the page and the files go in `public/fse`, both written by one publish script from one export. No `next.config.js` rewrite: with it, a request for an old script file gets the page back, and Amplify caches that for a year.
  - **Base path:** `/fse` set for web builds only (`app.config.js` and an env value), so phone builds and OTAs do not change.
  - **Card:** `"fse"` in `lib/modules.ts`, shown to everyone with Scheduler access (`accessibleModules`, `lib/rbac.ts`). This changes who sees what, so it needs the owner's go first, and a name: Support and Branch Managers get screens in it too.
  - **Sign-out:** signing out in `/fse` signs out of the whole portal (same cookie).
- **Decided (owner, 2026-12-16):** the card is named **Tech Support** and shows to everyone with Scheduler access (no access of its own).
- **Built (2026-12-16):** app commit `0d1a014` (pushed); portal commit `e54789f0` on `feat/fse-web-module`, PR #253 to `main` (merged 2026-12-16, see below).
  - App (`feat/portal-integration`): sign-in from `/team`, the idle rule, `/fse` base path for web builds only, same-origin address, `scripts/publish-web.mjs`, `scripts/check-idle.mjs` (see docs/CHANGELOG.md).
  - Portal (branch `feat/fse-web-module`, worktree `C:/Users/WEB-DEV/esprint-portal-fse`, from origin/main `ea0f2cb8`): `MODULES.fse` (Tech Support, `/fse`) and the rule in `accessibleModules` / `canAccessModule`; the card and the header switcher open it with a full page load; `app/fse/[[...path]]/route.ts` serves the page (`no-cache`; 404 for missing build files); `public/fse` and `app/fse/html.ts` from the publish script; `/team` gives `me.email`; `tests/fse-module.test.mjs`; `.graphifyignore`. Type check and all 422 portal tests pass.
  - Checked locally at `localhost:8090/fse` (`/api` to staging): a day-old activity mark ended the session first, as the portal does; after the owner signed in, a reload of `/fse/profile` opened Profile signed in; icons load. The portal's own route handler and the card were not run (no local portal database here).
- **Staging (2026-12-16, owner's go):** `sandbox` `36448380` (cherry-pick of `e54789f0`; Sales CRM and the docs left out, as `sandbox` lacks them; `tsc` clean, 409 tests 0 fail), live after the owner's Manual Deploy on Render. Checked: the dashboard shows the **Tech Support** card; it opens `/fse` already signed in (no second login) on the Branch Manager Home with the jobs; a reload of `/fse/profile` stays there ("1.1.0 · web"); Back returns to the dashboard still signed in; no console errors. With curl: `/fse` and `/fse/job/42` give the page (`no-cache`), an old script name gives 404, the script (2.5 MB) and an icon font under `/fse/assets/node_modules/...` load, `/api/scheduler/team` without a login gives 401. Not yet: a phone browser, the 60-minute idle sign-out on a live portal, an FSE account. Amplify (production) may serve `public/` differently: check there after the merge.
- **Owner's fixes after seeing it (2026-12-16):** a *Portal* link next to the logo back to the dashboard, and "1 Order" (app `9ed58c3`, PR #253 `c47f0422`, `sandbox` `1e635ce7`; Render deploy started by Claude on the owner's go, live ~4.5 minutes later). Checked on staging: the link shows and opens `/dashboard`; the badge reads "1 Order".
- **FSE account on a phone browser (2026-12-16, emulator Chrome, staging, the owner signed in the test Senior FSE):** `/fse` shows the FSE Home (own 14 jobs, Portal link, On Duty); the Active job opens its job page (Service Actions, requisitions); *Portal* opens the dashboard, where the FSE sees the Support Scheduler card and the **Tech Support** card (4 modules). View only: no status pressed. The Tech Support card has no role tag (the Scheduler card shows "Senior Fse").
- **Review fixes (2026-12-16, owner: "follow all your suggestions"):** app `6ebe23d`; portal `7e6c14c1`. The card shows the Scheduler role tag and closes with the Scheduler's maintenance (card, `/api/my-modules`, `/fse`); signed-out `/fse` goes to `/login`; an orange bar instead of a blocking dialog before the 60-minute sign-out; session end and Sign out open the portal's login page; no jobs or chats kept in the browser; no stale sign-in reuse on the web; `/team` `me.impersonating` (a purple Switch User bar in the app) and a light `?me=1`; `customHttp.yml` caches `/fse/_expo` and `/fse/assets` a year. Conflict found: only `docs/AGENT_NOTICES.md` with main's #254–#258 (both notices kept); no code conflicts (main's #256 sign-in fix does not touch the app: it reads access from `/team`). `tsc` clean, 441 tests 0 fail, CI (tsc, tests) green.
- **Staging (2026-12-16):** `sandbox` `5a57186b`, Render deploy by Claude. Signed out: `/fse` and `/fse/job/42` → 307 `/login`; new script 200, old 404; `/team?me=1` 401. Signed in (Scheduler Admin): card with "Admin · Module Admin", opens Manager Home; `?me=1` used; the idle bar shows at 59.3 min and clears on mouse move; no jobs/chats keys in localStorage; no console errors.
- **Production (2026-12-16):** PR #253 merged by Claude on Mark's go (squash `c7c491ee`); Amplify live about 7 minutes later. Signed out: `/fse` 307 `/login`; script 200 `public, max-age=31536000, immutable`; Ionicons font 200 immutable; old script 404; `/team?me=1` 401. Signed in (Mark): Manager Home with live data, no console errors. Revert if needed: `git revert c7c491ee` by PR.
- **Not tested live:** the 60-minute sign-out redirect (it would sign the tester out; covered by `scripts/check-idle.mjs`) and the Switch User bar (needs a Switch User session). An app update for phones (OTA) with `?me=1` waits for the emulator check with the FSE account.
- **Phone frame for the demo (2026-12-16, owner):** on a laptop `/fse` shows the app in a phone frame (390 px screen), no scrollbars inside it, tab labels no longer cut off (app `3ef8898`, `a790c2c`, `55edad7`). Staging `sandbox` up to `a1678cd2` (three Render deploys by Claude); production by portal PR #260, merged on the owner's ask (squash `7a5b1084`). Checked on both: Home in the frame, the ticket page and the Move or reassign sheet open inside it (closed with Cancel), the day row still scrolls sideways; production shows live data.
- **Demo test tickets (2026-12-16, owner's ask, staging only):** 5 more Scheduled tickets for the test FSE "Testing" (Dec 17, 18, 19, 21, 22), each on its own open NetSuite sandbox case with a different customer, all Proceed for L3 in NetSuite: cases 5925, 5939, 5964, 5966, 5971. Location starts with "TEST Claude - safe to delete - N of 5"; made with the Scheduler's own `POST /api/scheduler/jobs` as Scheduler Admin. Delete them after the demo.
- **Portal main also has #259 (2026-12-16, not ours):** Tech Support's own maintenance switch (`fseClosedBy` in `lib/maintenance.ts`; Settings has a "Tech Support" row after the Scheduler).
- **Decided (owner, 2026-12-17): into the Support Scheduler.** Tech Support is no longer its own dashboard card: the Scheduler's tab row gets a *Web View | Mobile View* switch, Mobile View = `/fse` (this replaces the 2026-12-15 own-card choice). Portal: `SchedulerTopNav` switch (hidden for non-elevated users while the "fse" maintenance switch is on), `MODULES.fse.enabled = false` (off the dashboard, switcher, Ctrl+K and login ring; `/fse`, its maintenance switch and Scheduler access unchanged). App: *Web View* on Home → `/scheduler` (was *Portal* → dashboard), and the switch beside the frame on laptops ≥ 900 px (Home only). Portal PR #264 (`feat/scheduler-mobile-view`, `44cdd683`, app build `9e6bb26`), opened 2026-12-17, not merged; `tsc` clean, `npm test` 437 pass / 0 fail. On staging 2026-12-17: `sandbox` `ee66da8c` (cherry-pick; docs kept as on sandbox), Render manual deploy, live after about 5 minutes (the new build file answers 200). Sandbox has no Tech Support maintenance switch, so the Mobile View hiding can only be checked on main code. Portal CI did not run: GitHub Actions refused the jobs (account billing / spending limit), as on main since 2026-12-16.
- **Staging test, Web View | Mobile View (2026-12-17, the owner signed in: Chrome as Programmer/Admin, emulator as the test Senior FSE):** works: no Tech Support card on the dashboard or in the module switcher; the Scheduler's switch (right of the tabs, aligned with the page; on a 384 px screen only *Mobile View*, on its own line under an admin's 5 tabs; dark mode readable) opens `/fse`; the switch beside the frame shows on Home only (gone on a ticket screen) and its *Web View*, the in-app *Web View* link and the browser's Back all work; no console errors. Found: the current *Web View* pill still shows a hand cursor (its `cursor:default` is overridden by `.sch-tab`, later in `globals.css`); signed out, `/fse` goes to `/login` without `?next=` (older). **Phone offline (airplane mode, view only, no status pressed):** the No-internet bar and the kept list (10 orders), contact and concern, the job page, the kept NetSuite messages, Routes and Profile all work, also after closing and reopening the app offline; back online, pull-down brings the live list back. Found: after reopening offline the 🔒 *Closed in NetSuite* marks are gone (the kept list has no case status); *Add report* looks usable offline and only fails with "No internet" when pressed (not kept to send later). Not tested: a status change offline (no Accept/Start/Ongoing/Done on test tickets).
- **Fixes from that test (2026-12-17):** portal PR #264 `19cccb67` (main merged in first, `03095a26`): signed out, `/fse/<screen>` → `/login?next=<screen>`; the current *Web View* pill's cursor. App `76a9e6e`: NetSuite case statuses kept with the phone's jobs list (🔒 offline), clearer offline *Add report* message, the Scheduler role on Profile. On staging as `sandbox` `838bae4a` (sandbox keeps its own maintenance check in `app/fse`), deployed on Render and live: `/fse/tickets` signed out answers `/login?next=%2Ffse%2Ftickets`; the cursor rule is in the live CSS. Phones: tested on the emulator in Expo Go (dev build of `76a9e6e`, staging, the owner signed in the test Senior FSE; Metro over `adb reverse` so the app restarts while the phone is in airplane mode): Profile shows "Senior FSE"; after closing and reopening offline the cards keep 🔒; *Add report* offline shows the new message and keeps the text (nothing sent; the test text was left unsent). App update published on the owner's go 2026-12-17 ~13:18: EAS Update group `4a606550-8a94-4c8d-a125-5cc14abb6ffe`, channel `main`, Android, runtime 1.1.0, `--environment preview` (the bundle has the staging address and the new Add report text); the emulator's test APK showed "New update ready" and its log shows that update group downloaded.
- **App update `18694796` (2026-12-17, app `846a772`):** Service Actions' *Getting location...* waits at most 15 s for GPS (then the last known place or "Location not available") and 5 s for the address (then coordinates), so it no longer hangs without signal; *Profile › About* checks for a newer version. Phones only; the web build `/fse` gets *About*'s web text with the next publish into PR #264.
- **Merged to production (owner's go, 2026-12-17):** PR #264 squash-merged as `dad715e6` (main `0cd44a0c` merged in first, `ae0623f2`, only `docs/AGENT_NOTICES.md` conflicted: both notices kept). Checked locally on that commit: tsc clean, `npm test` 495 pass, 0 fail, 33 skipped. Amplify deploys main. The web build in it is app `76a9e6e` (no *About* update check yet).
- **Ready to close (owner, 2026-12-19):** the app's Done keeps the ticket Ongoing (yellow) until the Service Manager closes the case; Scheduler › *Ready to close* lists finished visits with open cases and its Close also sets Successful. Portal branch `feat/scheduler-ready-to-close` (`9ff3eb1a`, no PR yet), on staging `sandbox` `c2ceeaf3`; app `src/utils/reports.js` + `TicketContext.js`. Needs the business owner's OK before main (it changes when tickets count as Successful in KPIs).
- **Next:** a new app web release is a portal change (publish, PR, merge).
- **To check:** portal #252 (`ea0f2cb8`) made the Scheduler's Close treat an "Ink User?" refusal as not an error; whether the app's *Close NetSuite case* should mirror it.

## Decisions still needed

1. Who approves parts and budget requests (the old app design says budget needs manager approval)?
2. Must the app work offline?
3. Push notifications: needed for the pilot or later? Today the app has none, and the Notifications screen is hidden in portal mode (2026-11-27). Push needs the portal to send them when a job is assigned or changed (a portal change), a Firebase project for Android, and an Apple Developer account for iPhone.

## Requests to the portal team (drafted 2026-11-27, to be sent by the app owner)

| # | Request | Why |
|---|---|---|
| 1 | A longer session for sign-ins from the app (e.g. one work shift, 12 hours unused), instead of the 60-minute idle rule (`IDLE_TIMEOUT_MS`, `lib/session.ts`; `/api/auth/refresh`) | FSEs leave the phone unused for over an hour in the field and must sign in again. The app keeps the sign-in across restarts but cannot (and must not) get around the portal's idle rule |
| 2 | Let an FSE read the NetSuite case messages of their own jobs (`netsuite-cases?messages=` is for job editors only) | The client's concern, contact person and phone are only in the messages. **Done by the portal 2026-12-02** (`dev` 614e7a36, Support's request), and on `main` with #149 (2026-12-08) |
| 3 | Review the shared first-login default passwords the login route accepts for RDS-only accounts | The login is now used from phones |
| 4 | Review `mobile-api` (my-jobs, team, clone script) as a pull request to `main` when the pilot is approved: **opened 2026-12-01 as #28**, brought up to date with `main`, #89 limits, audit log and busy-technician rule on 2026-12-08, waiting for review and merge | Uploads to `main` go through a PR (rule of 2026-11-27) |

## Security notes for the portal team

- `GET /api/scheduler/data` returns every branch's jobs to anyone with Scheduler access; the FSE "own tickets" filter runs in the browser. The new `my-jobs` route filters on the server.
- The login route accepts shared first-login default passwords for RDS-only accounts. Review this before the login is used from phones.
- `POST /api/auth/login` answers with the login token's access (Cognito `custom:access`). Scheduler access approved for an account that already had a portal login (Registration Approvals, Users & Permissions) is written to `module_access` only, so it is missing there; the web is not affected because it reads `module_access` on every call. Found 2026-12-11 when an approved test account could not sign in to the app; the app now lets `/api/scheduler/team` decide (it checks access as the web does). Sent to phones by OTA `a9854668` (2026-12-11).
