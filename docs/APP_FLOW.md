# App flow

How a ticket moves through the app, who does what, and which statuses exist. This describes **demo mode**; portal mode is at the end.

## Roles

| Role | Home after login | Can do |
|---|---|---|
| **Support** (hotline) | Support Desk | Create tickets, add notes, close a ticket solved by phone or remote |
| **Branch Manager** | Manager Portal | Approve, place on hold, close by phone or remote, escalate to onsite, schedule and assign an FSE |
| **Field Service Engineer (FSE)** | Today's Schedule (My Jobs) | Choose phone support or onsite, start, mark ongoing, arrive, finish or mark pending, request parts and budget, make the service report and get the client's signature |

## Ticket lifecycle

```
Support creates ticket ─► Pending Approval ─► (BM approves) In Assessment
                                                   │
                       ┌───────────────────────────┼─────────────────────────────┐
             BM closes (phone/remote)        BM escalates                   BM holds
                       ▼                           ▼                             ▼
                    Closed                     Escalated ──(BM assigns FSE + date)──► Assigned to FSE
                                                                                         │
                                                                     FSE starts ─► Onsite
                                                                                         │
                                                       ┌─────────────────────────────────┴───────┐
                                                 FSE done                                 FSE pending (reason)
                                                       ▼                                          ▼
                                                    Closed                                     Pending
```

Support can also close any open ticket as solved by phone or remote.

### FSE steps on an assigned job

1. **Service type:** Phone Support (goes straight to Done) or Onsite. Onsite needs the checklist: job ticket # and accounting approval (budget request and backup part optional; a ticked backup part needs at least one part). Accounting approval is read from the NetSuite case (`custevent2`, ticked by AR); onsite stays locked until it is ticked (the FSE ticks it only when the portal can't tell).
2. **Start Onsite:** the ticket becomes **Going to Client** (**Onsite** in the demo). A second visit starts its steps over (since 2026-12-22). The app loads the list first, so a ticket a companion already started, arrived at or finished is not started over; it says so and shows the current step (since 2026-12-26).
3. **Mark as Ongoing:** on the way, with GPS; still *Going to Client*.
4. **On Arrival:** the ticket becomes **Ongoing Repair**. GPS, then the service charge (*Service fee* with an amount, *No fee* or *Warranty*), then one box: the FSE's note (labelled *SR 2*, Service Report 2, optional; "SR 2" in the summary and the NetSuite report text too) and, under it, the client's signature (required) that the FSE arrived (since 2026-12-22). All show in the summary and the report.

   **SR 2 card** (since 2026-12-26), on the ticket from On Arrival on and in the service summary: *Check prices* (later *Revise prices*) for the final prices: standard or special price, each part used and the service, *VAT in* or *VAT ex*; the 12% VAT and the total are computed. *Add SR 2 picture* and *Add reference* attach pictures (needs signal). The prices are fixed once the client signs; a revision before that ends the open sign link, so send the email again. The web Schedule shows the same on the ticket.

   Each GPS step saves the street address; when none comes back (offline phones, and always on the web build), the coordinates are saved instead. *Getting location...* waits at most 15 seconds for a GPS fix (then the phone's last known place, up to 10 minutes old, or "Location not available") and 5 seconds for the address (since 2026-12-17; before, without signal it could wait very long), e.g. "14.55432, 121.02441" (since 2026-12-15; before, "Location captured (address unavailable)").
5. **Done:** GPS and the service findings (*Diagnostic Done*, *Action*, *Recommendation*); the ticket is **Closed** on the phone (*Done · for closing* until the Service Manager closes it: since 2026-12-22 the portal ticket is L1 Done, L2 Done or Service Done right away and waits in the Scheduler's *Ready to close*) and the service summary opens (report PDF, print or share, client e-signature by email: with a portal, the portal emails the client the report's details (Diagnostic, Action done, Recommendation, parts, the fee on older jobs, technician, date) and a one-time link to its `/sign` page, which shows the same details, valid 72 hours, and the summary shows the signature once the client signs (while it is open it checks every 30 seconds for 15 minutes, since 2026-12-15, so it does not keep the portal session alive; then *Check Now*); on a portal without the e-sign, *Send Email* says "Client e-sign by email isn't on this server yet"). With a portal that allows the FSE *Add report*, the Done report (machine, Diagnostic, Action done, Recommendation, parts used, the fee on older jobs, arrival time and note, done time) also goes on the NetSuite case as an internal report (never sent to the customer), shown under NetSuite Messages as "Report by *FSE* (via Portal)", and its Diagnostic, Action done and Recommendation fill the case's Service Report fields (Diagnostic Done, Action Done, Recommendation; shown in its System Notes too); the case's Service Status follows how the FSE finished (since 2026-12-15, with a portal that has it): "Service Done" when the FSE went Onsite; by Phone Support, "L2 Done" for a Remote Support job and "L1 Done" for any other; a job with no service type goes by its type; without signal it goes once the phone is back online; if the portal refuses (e.g. a locked case), the app says so once and the FSE adds it by hand.
6. Or **Pending:** a reason is required; the ticket becomes **Pending**.

Parts and budget requests can be made while the job is Onsite or Pending.

## Statuses

| Status | Label | Color | Set by |
|---|---|---|---|
| `PENDING_ACCOUNTING` | Pending Approval | `#F59E0B` | Support, on creating the ticket |
| `IN_ASSESSMENT` | In Assessment | `#8B5CF6` | Branch Manager approves |
| `ON_HOLD` | On Hold | `#64748B` | Branch Manager (with a reason) |
| `ESCALATED` | Escalated | `#EC4899` | Branch Manager |
| `ASSIGNED_FSE` | Assigned to FSE | `#0EA5E9` | Branch Manager assigns FSE and date |
| `ONSITE` | Onsite | `#F97316` | FSE starts |
| `SERVICE_PENDING` | Pending | `#EF4444` | FSE, with a reason |
| `CLOSED` | Closed | `#10B981` | Support, Branch Manager or FSE |
| `OPEN` | Open | `#2563EB` | Only in the history ("Ticket created") |
| `PENDING_SCHEDULE` | Pending Schedule | `#0891B2` | Not used by any screen |

Defined in `src/utils/ticketUtils.js`.

## Known gaps (demo mode)

- **On Hold** has no way out: no screen moves a ticket off hold.
- **Parts and budget requests** stay pending: nobody approves them in the app.
- **Data is in memory**: every reload brings back the sample tickets. Only the profile, duty status and theme are saved (AsyncStorage).

## Portal mode

With `EXPO_PUBLIC_PORTAL_URL` set, people sign in with their portal account and the app follows the portal's Support Scheduler (option A, decided 2026-11-27). Every ticket is a Scheduler job with an employee, as the Scheduler's ticket form requires.

```
Support takes the call ─► Phone Support ticket (assigned to them, from the NetSuite case)
        │
        ├─ solved on the call ─────────────► Closed
        └─ needs a visit ─► Pending (note why)
                                   │
              Branch Manager ──────┴─► Onsite ticket for an FSE + date (same NetSuite #) ─► Assigned to FSE
                                                                                              │
              FSE: Start ─► Onsite ─► Done ─► Closed   or   Pending reason ─► Pending
```

| Who signs in (from the portal) | App screens | Can do |
|---|---|---|
| **Job editors** (Service Manager, BSM, Branch, Scheduler admin; programmers, super admins) | Branch Manager | Tickets of their branches; open an Onsite ticket for a call marked Pending; move or reassign a Pending ticket (who is free / busy / on leave shown). A multi-day Installation is moved on the Schedule page |
| **Hotline Staff (☎) and Service Coordinators** | Support | Every branch's tickets; new Phone / Remote Support ticket from a NetSuite case (assigned to themself); on their own ticket: Solved → Closed, or Needs onsite visit |
| **Everyone else with Scheduler access** (Senior / Junior FSE, Trainee, Employee) | FSE | Their own jobs (main employee or companion): Start, Done, Pending with reason |
| Not on the Scheduler's staff list (matched by name) | Empty My Jobs with "Your name is not on the Scheduler's staff list…" |
| No Scheduler access (e.g. another department) | **Not let in**: right after the login the portal's own check (`/api/scheduler/team`, the same as the web's, so access approved in the portal counts) refuses, the login screen says "You don't have access to the Support Scheduler. Ask your Scheduler admin to add you." and the portal session is closed (on the phone; on the web build it is left, as it is their whole portal sign-in). On a portal without `/team` the login token decides: "This app is for the Support Scheduler team. Ask your Scheduler admin for access." |

**In the portal (web build at `/fse`, live since 2026-12-16; since 2026-12-17 the Support Scheduler's *Mobile View*, opened from its *Web View | Mobile View* switch, no longer a card of its own):** no second login. Opening it asks the portal who is signed in, so the same screens as above open straight away; someone not signed in to the portal gets the portal's login page. A sign-in saved in the browser for someone else is never reused, and in a normal browser tab nothing from the jobs or chats is kept (a shared PC). The portal's idle rule applies (12 hours for FSEs since 2027-01-01, 60 minutes for everyone else): an orange bar warns in the last minute, then the session ends for the whole portal, even with a sheet open, and the portal's login page opens; signing out of the app signs out of the portal too and opens it. It closes with the Support Scheduler or with its own Tech Support switch (Settings › Maintenance); while only its own switch is on, the Scheduler hides *Mobile View* (Super Admins and Programmers still see it). *Web View* next to the logo on Home goes back to the Scheduler. With Switch User on, a purple bar says whose screens these are. If the portal can't be reached on opening, it says so and asks to reload (it does not open on an old sign-in).

**As an app on the phone (web build, since 2027-01-01):** opened in a phone's browser, `/fse` can be installed: a strip above the tabs says *Install* (Android asks at once; on an iPhone it explains *Share › Add to Home Screen*), and Profile has the same row after the strip is closed. The installed app has its own icon and name (*Tech Support*), opens without signal, keeps the last list (and for FSEs the open tickets' messages) as the Android app does (see *Without internet*), and shows the app's own login screen instead of the portal's page. At sign-out everything kept leaves the phone.
- **Notifications:** the strip then offers *Turn on notifications*, once on each phone; a test message shows that they work. The FSE gets one when somebody schedules a ticket for them, moves it, takes them off it or cancels it (from the Schedule page, the app or the Chatbot's dispatch). A tap opens that ticket. They stop at sign-out. iPhone: iOS 16.4 or later, and only in the installed app. The Android app (APK) gets no notifications.
- **New version:** *New update ready* above the tabs, and *Restart*.
- **Coming back to the app** loads the list again, also by tapping a notification.
- **Back** with the findings, parts or budget form open closes the form only; what was typed is still there when it is opened again.
- **One phone, two people:** when somebody else signs in to the portal in the same browser, the app asks to sign in again. What the first person did without signal waits for them and is never sent under the other name.
- **Print** on an iPhone: when nothing opens, the sheet says what to do (update iOS, or print from Safari).

**Set a new password** (since 2026-12-15, as the web's login page): when the portal answers a sign-in with "New password required." (a first sign-in with the shared default password, an account an admin made with a temporary password, or, on production, a Scheduler admin's reset, portal #198), the login card asks for *New password* and *Confirm new password* (at least 8 characters with uppercase, lowercase, a number and a symbol). *Save & Sign In* sends it to the portal (`/api/auth/set-password`), which saves it and signs the person in; then the same access check and screens as any sign-in. A password the portal refuses can be typed again; when the step has expired (the portal allows only a few minutes) or anything else fails, the card goes back to sign-in with the portal's message. *Back to sign in* leaves the step. The app and the website share one sign-in, so the new password works on both.

In portal mode the app shows the Scheduler's own status words (one list for the app, the Scheduler and the NetSuite case's Service Status, owner 2026-12-22) with the app's colours. The app sets them by itself at each step (`portalStatusFor` in `src/utils/reports.js`); the portal writes the same status on the NetSuite case. One way: a change in NetSuite never changes the ticket. Not on production yet:

| Shown as (Scheduler key) | App status (code) | Set by the app when | Ready to close |
|---|---|---|---|
| Ongoing Support (`support`) | `ONSITE` | Support creates a Phone or Remote ticket | no |
| L1 Done (`l1done`) | `CLOSED` | solved, Phone Support | yes |
| L2 Done (`l2done`) | `CLOSED` | solved, Remote Support job | yes |
| Proceed to Onsite (`fail`) | `SERVICE_PENDING` | Support: the call needs a visit (with a note) | no |
| Scheduled (`scheduled`) | `ASSIGNED_FSE` | a visit is assigned to an FSE | no |
| Going to Client (`toclient`) | `ONSITE` | Start Onsite and Ongoing | no |
| Ongoing Repair (`ongoing`) | `ONSITE` | On Arrival | no |
| Service Done (`success`) | `CLOSED` | Mark as Service Done after going onsite | yes |
| Pending (`pending`) | `SERVICE_PENDING` with a reason, else `ASSIGNED_FSE` | Mark as Service Pending: "Others" on the web, with the reason as the note | no |
| No Update (`noupdate`) | `ASSIGNED_FSE` | by hand in the Scheduler | no |
| Canceled Service (`cancel`) | `CANCELLED` | by hand in the Scheduler | no |
| Rescheduled (`rescheduled`) | `CANCELLED` | the web's Reschedule; never written to NetSuite | no |

A done ticket whose NetSuite case is still open reads e.g. *Service Done · for closing* (amber; FSE Home: *For closing*) until the Service Manager closes the case. Jobs an older app marked Done before 2026-12-22 stayed Ongoing on the portal and still read as done (`oldDone`).

**View as** (Branch Manager screens only): Profile › *View as…* shows the app as one of your people see it (Hotline Staff and Service Coordinators get the Support screens, the field roles the FSE screens with their own jobs). View only: nothing can be saved; *Exit* on the dark strip above the tabs, or Profile › *Exit View as*, returns to your own screens. Managers and BSMs are not listed.

**New update ready** (every role): when the app has downloaded a newer version in the background, a dark strip says so above the tabs (and under *Need Help?* on the login screen); *Restart* opens the new version at once. Without a tap, it opens the next time the app is opened. Profile › *About* shows which version runs ("1.1.0 · update Dec 11, 1:08 PM") and, on a phone, checks for a newer one when tapped (since 2026-12-17): "You have the latest version", or it downloads the new one and offers *Restart*, or "Can't check for updates right now" without internet. On the web build it says the web version updates with the portal (reload the page).

The Support and Branch Manager home has a **day strip** (All, past days, Today): tap a day to see that day's clients; it opens on Today. A multi-day Installation counts on each day it covers.

The FSE's **Routes** lists their open jobs, earliest day first; the arrow on a stop opens Google Maps with directions from where the phone is (no map inside the app). The **Notifications** screen is hidden in portal mode: it lists the demo's own updates. The portal's notifications come to the phone itself, in the installed web app only (see above). While signing in takes over 5 seconds, the login screen says the server may be waking up.

**Without internet (the Android app and the installed web app, not a browser tab; Support and Branch Managers since 2027-01-02, see the end):** each time the jobs list loads, the phone keeps a copy of it (the tickets with their notes, client details and NetSuite case status, so 🔒 *Closed in NetSuite* still shows; the status since 2026-12-17) and the NetSuite messages of the open tickets. Without signal Home shows that copy with a yellow strip ("No internet, or the signal is too weak. Showing the list saved on Dec 8, 2026 8:15 AM.", then what still works), which goes away by itself a few seconds after there is signal, and an open ticket shows its kept messages. The same when the portal itself is down; the strip says which of the two it is. Every step and report is written on the phone before it is sent (2027-01-01), so closing the app loses nothing: what was done meanwhile shows on the kept list and is sent, in order, once there is signal and the app is open (a phone cannot send it while the app is closed). If the phone cannot keep it (storage full), the app says to stay open. If the portal refuses one (e.g. the office cancelled or rescheduled the ticket), the app says so with the portal's reason and loads the list again; report details of a ticket the FSE was taken off stay on the phone and are sent once they are on it again. Only messages of tickets that were open at the last load are kept; a ticket opened with signal reads its messages again and the kept copy takes them, so without signal the FSE sees the messages as last read. The copy is per person and leaves the phone on sign-out or when the session ends. GPS, findings and the report are kept and sent the same way; the client's signature by email needs internet. Signing in still needs internet. *Add report* is not kept: without signal it says the report is not sent yet and keeps the text, to press again with signal. **Support and Branch Managers** keep their last list the same way, with its people and branches, but not the NetSuite messages and the arrival signatures. Support can still finish a call (kept and sent later); Branch Managers can read. New, changed and moved tickets, *Close NetSuite case* and *View as* need signal. Coming back to the app after more than 10 minutes asks for a new list; without signal the yellow strip then says how old the one on screen is.

Each ticket also shows its **NetSuite case status**, read through the portal like the web Scheduler does: under the NetSuite # on the detail screen ("NetSuite: Onsite Support · Service Done", or "🔒 Closed in NetSuite"), and a 🔒 on the list cards when the case is closed. A Pending ticket with a 🔒 means the case was already closed in NetSuite: check with Support before going.

**New Ticket (Support):** typing the NetSuite # (2 or more digits) lists the matching cases under it (a spinner with "Searching NetSuite…" shows while NetSuite answers, which can take a few seconds), as the web Scheduler's ticket form does (case #, Service Status, ES branch, client, technician). Tapping one fills the client, location, machine, serial, branch and the type (Phone or Remote Support, when the case status says so). *Find* still looks up one exact number.

**Not closed:** as on the web calendar, a ticket whose day has passed and that is still open (Assigned to FSE, Onsite, or a Pending set on the web) also shows on Today, until it is closed or done in NetSuite. A web Pending with a Next visit date (portal #159) waits instead: it shows on its own day and on the visit day (also counted as that day's work in the Branch Manager's employee list), and only after the visit day on Today again. Proceed to Onsite, leave and absence do not carry over. Since 2026-12-09 the card has no red "Not closed" tag.

**Field names** are the web Scheduler's job form's: Customer Name, Location / Department, Machine Model, Serial Number, Job Type, Employee, Date, Branch Serviced, and the note named for the status (e.g. "Pending reason"). Contact Person, Phone and the client's concern (*Details*) have no Scheduler field: the app reads them from the NetSuite case's intake message (`Contact Person:`, `Contact number:`, `Concern:`), or takes the client's first message as the concern when the case has no such template. An FSE's cards get them as the list loads; Support and Branch Manager lists once a ticket is opened. Dates read "Nov 28, 2026".

**Colours and words** are the app's own (the FSM process document, since 2026-12-09; before that the app used the web Scheduler's legend): Assigned to FSE sky blue, Onsite orange, Pending red, Closed green, Cancelled gray, Rescheduled teal (closed: it moved to another day), 🔒 Closed in NetSuite. The Home filters are All, Active, Upcoming and Done, and each card says Next Up, In Progress or Completed; a canceled or moved ticket says *Canceled Service* or *Rescheduled* instead (since 2027-01-02) and counts under Done. On every Home (FSE, Support, Branch Manager) Active means Onsite or Pending and Upcoming means Assigned to FSE (not started yet), whatever the day; the day strip picks the day. Leave and absences show as cards too (On Leave amber, Absent red), counted only under All; FSEs don't see their own (the portal's `/my-jobs` leaves them out).

**Branch Manager tickets follow the web Scheduler's job ticket** (same API, fields and rules): New Ticket and *Edit ticket* on any ticket (type incl. Others, On Leave, Mark Absent; date and Est. End Date for an Installation; employees; every status with its required note; *Delete ticket*). A web Pending's Why pending and Next visit date (portal #159) show under the status and are kept on save; the app can't change them. When the answer to a save gets lost, saving again makes no second ticket and keeps what was corrected in between. The employee list shows the branch's people and whoever is already on the ticket. When someone else saved the ticket while it was open here, their changes stay; if both changed the same field, the ticket was cancelled, rescheduled or deleted, or it was finished and gets a new day or employee, the save is refused with who and what, and the list loads again. *Move* works the same way. The ticket also shows the case's NetSuite messages.

**NetSuite Messages** (the web ticket's Report panel) show on the FSE job sheet, the FSE ticket screen and the Branch Manager ticket: newest first and in full, older ones three lines each, opened by a tap, tagged Incoming · Customer / Outgoing · *name* / Intake. The portal decides who may read them: job editors any case, a technician only their own tickets' cases (portal #149 on `main`, 2026-12-08). When the portal says no, the card is hidden. A report written from the portal is tagged Outgoing · *name* (via Portal). **✍️ Add report** above the messages (for the people the portal allows, `me.canAddReports`): an internal note on the NetSuite case, never sent to the customer, as the web Report panel; the messages reload after it is added.

**New Ticket (Branch Manager):** the same NetSuite # list and autofill, then type (Onsite, Installation, Phone, Remote, Others), day, branch and employees (tap everyone who goes; the first tapped is the main one; each shows Free / N jobs / On leave for that day) › *Create and assign*: a Pending job for that person, on their Home at once. Multi-day Installations get their other days on the web Schedule page.

**🔒 Close NetSuite case** (Service Managers, and approved closers with a NetSuite token): a card on the ticket while its NetSuite case is open ("Done here. Close the NetSuite case too?" once the job is done). Not on a ticket of a branch they may only look at. A confirm first; then the portal closes the case, with the closer's name on it, as the web Scheduler's Close Case does. Jobs marked Done or Solved do **not** close the NetSuite case by themselves. The list needs the portal's `/api/scheduler/team?q=`; on a portal without it, no list shows and *Find* works as before.

GPS, the arrival note and signature, findings, parts and the ticket's notes are saved on the portal as the job's service report (since 2026-12-12, on staging until PR #28 merges), so every phone and the Support and Branch Manager screens show the same summary: the portal's report is shown, with only what this phone has not sent yet on top, and the notes, parts requests, budget requests and back-up parts of everyone on the ticket are joined; without signal they are kept on the phone and sent once back online. *Send Email* refuses a report with no Action; the client's e-signature is kept by the portal once its e-sign is live. Details and open decisions: [NETSUITE_INTEGRATION_PLAN.md](../NETSUITE_INTEGRATION_PLAN.md).
