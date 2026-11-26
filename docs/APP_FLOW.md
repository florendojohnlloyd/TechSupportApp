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

1. **Service type:** Phone Support (goes straight to Done) or Onsite. Onsite needs the checklist: job ticket #, accounting approval, backup part (budget optional).
2. **Start Onsite:** the ticket becomes **Onsite**.
3. **Mark as Ongoing:** on the way, with GPS.
4. **On Arrival:** GPS, and the service fee (fee, no fee, or warranty).
5. **Done:** GPS and service findings; the ticket is **Closed** and the service summary opens (report PDF, print or share, client e-signature by email).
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

With `EXPO_PUBLIC_PORTAL_URL` set, people sign in with their portal account and My Jobs comes from the portal's Support Scheduler. Scheduling, approving and assigning stay in the portal.

| Who signs in | What the app does |
|---|---|
| Anyone with Scheduler access (FSE, Service Manager, BSM, Coordinator, Programmer, Super Admin) | Field view of **their own jobs** (where they are the employee or a companion). The home screen shows their role from the portal, e.g. "Senior FSE" |
| Not on the Scheduler's staff list (matched by name) | Empty My Jobs with "Your name is not on the Scheduler's staff list…" |
| No Scheduler access (e.g. another department) | **Not let in**: the login screen says "This app is for the Support Scheduler team. Ask your Scheduler admin for access." and the portal session is closed. If an old login token still lets them in, the portal refuses My Jobs: "You don't have access to the Support Scheduler…" |

| Scheduler status | Shown in the app as | App sends back |
|---|---|---|
| Pending, No update | Assigned to FSE | `pending` |
| Ongoing | Onsite | `ongoing` (on Start) |
| Proceed to Onsite | Pending (the note is the reason) | `fail` + note |
| Successful | Closed | `success` (on Done) |
| Cancelled | Closed | — |

GPS, findings, the service fee, the report and the signature stay on the phone for now. Details and open decisions: [NETSUITE_INTEGRATION_PLAN.md](../NETSUITE_INTEGRATION_PLAN.md).
