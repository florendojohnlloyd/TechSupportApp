# NetSuite Integration Plan
## ES Print Tech Support Mobile App

---

## Overview

Ang layunin ay i-connect ang mobile app sa NetSuite bilang single source of truth — lahat ng tickets, users, requisitions, at status updates ay galing at napupunta sa NetSuite.

---

## Architecture

```
┌─────────────────────┐        HTTPS         ┌──────────────────────┐
│   Mobile App        │ ◄──────────────────► │   Backend Server     │
│   (React Native)    │                      │   (Node.js/Express)  │
└─────────────────────┘                      └──────────┬───────────┘
                                                        │ OAuth 1.0 TBA
                                                        ▼
                                             ┌──────────────────────┐
                                             │      NetSuite        │
                                             │   REST API +         │
                                             │   SuiteScript        │
                                             └──────────────────────┘
```

---

## Phase 1 — NetSuite SuiteScript Setup

Gagawa ng SuiteScript 2.x RESTlets sa NetSuite para i-expose ang mga endpoints.

### RESTlets to Create

| Script | Purpose | HTTP Methods |
|--------|---------|-------------|
| `SS_Auth.js` | Verify employee login | POST |
| `SS_Tickets.js` | Get/Create/Update support cases | GET, POST, PUT |
| `SS_Requisition.js` | Get/Create parts & budget requisitions | GET, POST |
| `SS_Employees.js` | Get FSE list, employee info | GET |
| `SS_Assignments.js` | Assign FSE to ticket | PUT |

### NetSuite Records Mapping

| App Concept | NetSuite Record |
|------------|----------------|
| Ticket | Support Case (`supportcase`) |
| Parts Request | Requisition (`requisition`) |
| Budget Request | Expense Report / Requisition |
| FSE User | Employee (`employee`) |
| Branch Manager | Employee (with role) |
| Support Agent | Employee (with role) |
| Ticket Status | Case Status (custom field) |

---

## Phase 2 — Backend Server (Middleware)

Node.js + Express server na nag-a-act bilang proxy sa pagitan ng app at NetSuite.

### Endpoints

```
POST   /api/auth/login          → Verify user sa NetSuite employees
GET    /api/tickets             → Fetch all support cases
GET    /api/tickets/:id         → Get single ticket details
POST   /api/tickets             → Create new ticket (support role)
PUT    /api/tickets/:id/status  → Update ticket status
POST   /api/tickets/:id/assign  → Assign FSE + schedule
GET    /api/tickets/fse/:uid    → Get tickets assigned to FSE
POST   /api/requisitions/parts  → Submit parts requisition
POST   /api/requisitions/budget → Submit budget request
GET    /api/employees/fse       → Get list of available FSEs
```

### Authentication Flow

```
1. User enters email + password sa app
2. App sends POST /api/auth/login
3. Backend queries NetSuite employee record
4. Backend verifies credentials
5. Backend returns JWT token
6. App stores token, uses it for all subsequent requests
7. Token expires → re-login
```

### Tech Stack

```
Runtime:     Node.js 20+
Framework:   Express.js
Auth:        JWT + NetSuite TBA (OAuth 1.0)
Hosting:     Any VPS / AWS EC2 / Railway / Render
ENV vars:    NETSUITE_ACCOUNT_ID, CONSUMER_KEY,
             CONSUMER_SECRET, TOKEN_KEY, TOKEN_SECRET
```

---

## Phase 3 — Mobile App Changes

### Files to Update

| File | Change |
|------|--------|
| `src/services/api.js` | New file — all API calls |
| `src/services/auth.js` | New file — login/token management |
| `src/context/AuthContext.js` | Replace demo users with real API login |
| `src/context/TicketContext.js` | Replace mock data with API calls |
| `src/context/SyncContext.js` | New file — real-time polling |

### Real-time Sync Strategy

Since NetSuite walang native WebSocket push, gagamit tayo ng **polling**:

```
Every 30 seconds → GET /api/tickets → compare with local state
If may changes   → update UI automatically
User pulls down  → manual refresh
```

---

## Phase 4 — Data Flow Examples

### Login
```
App: POST /api/auth/login { email, password }
Server: Query NetSuite Employee by email
Server: Verify password hash
Server: Return { token, userId, role, name }
App: Store token in SecureStore
```

### Create Ticket (Support Role)
```
App: POST /api/tickets { clientName, concern, ... }
Server: Create NetSuite Support Case
NetSuite: Returns case ID (TKT-XXXXXX)
Server: Return new ticket to app
App: Add to local state → show in list
```

### Submit Parts Requisition (FSE)
```
App: POST /api/requisitions/parts { parts[], urgency, ... }
Server: Create NetSuite Requisition record
Server: Link to Support Case
NetSuite: Requisition pending approval
App: Show "PENDING" status
```

### Status Update (BM Approves Ticket)
```
BM updates in NetSuite UI
App polling detects change (every 30s)
App updates ticket status automatically
FSE sees updated status on their screen
```

---

## Phase 5 — Environment & Security

### .env file (Backend Server)
```env
NETSUITE_ACCOUNT_ID=your_account_id
NETSUITE_CONSUMER_KEY=xxx
NETSUITE_CONSUMER_SECRET=xxx
NETSUITE_TOKEN_KEY=xxx
NETSUITE_TOKEN_SECRET=xxx
JWT_SECRET=your_jwt_secret
PORT=3000
```

### .env file (Mobile App)
```env
API_BASE_URL=https://your-backend-server.com
```

---

## Implementation Order

```
Week 1:  Phase 1 — SuiteScript RESTlets sa NetSuite
Week 2:  Phase 2 — Backend Server setup + NetSuite connection
Week 3:  Phase 3 — Update mobile app (Auth + TicketContext)
Week 4:  Phase 4 — Testing, bug fixes, real-time sync
Week 5:  Phase 5 — Security hardening + deployment
```

---

## What's Needed to Start

1. NetSuite account access (SuiteScript enabled)
2. NetSuite TBA credentials (Consumer Key/Secret, Token Key/Secret)
3. Server/hosting para sa backend (kahit libre — Railway, Render)
4. NetSuite Account ID
5. Custom fields sa NetSuite (kung may kailangan i-add sa Support Case)
