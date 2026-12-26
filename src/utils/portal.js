// Link to the ES Print portal's Support Scheduler (see NETSUITE_INTEGRATION_PLAN.md).
// EXPO_PUBLIC_PORTAL_URL empty = the app runs on its built-in demo data.
// The web build is served by the portal itself (/fse): it calls the page's own address, so it shares the portal's
// sign-in cookie with no CORS. (No react-native import here: the node check scripts load this file.)
import { within } from './location';
import { oldDone } from './reports';
export const IS_WEB = typeof document !== 'undefined';
export const PORTAL_URL = IS_WEB && process.env.EXPO_PUBLIC_PORTAL_URL
  ? window.location.origin
  : (process.env.EXPO_PUBLIC_PORTAL_URL || '').replace(/\/+$/, '');

// The portal session (an ID token that lasts an hour, and a 60-minute idle limit) must be renewed.
// The portal website does it on its own; the app renews before a call once the last sign-in or
// renewal is over 25 minutes old. Left unused for over 60 minutes, the session ends (portal rule).
const RENEW_AFTER_MS = 25 * 60 * 1000;
let renewedAt = 0;
let onSessionEnded = () => {};
export const setSessionEndedHandler = (fn) => { onSessionEnded = fn; };

// Web: the portal's 60-minute idle rule (portal components/session-keep-alive.tsx) reads one "last activity" stamp,
// shared by every portal tab and /fse. The app writes it on the person's own input and at sign-in, as portal pages do,
// and ends the session once it is 60 minutes old, so background calls (the e-sign check) never keep a session alive.
const IDLE_MS = 60 * 60 * 1000;
const STAMP = 'esprint_last_activity';
let stampedAt = 0;
const stampOf = () => { try { return Number(localStorage.getItem(STAMP)) || 0; } catch { return 0; } };
const writeStamp = (value, maxAge) => {
  try { if (value) localStorage.setItem(STAMP, value); else localStorage.removeItem(STAMP); } catch { /* storage blocked */ }
  document.cookie = `${STAMP}=${value}; path=/; max-age=${maxAge}; SameSite=Lax`;
};
export const idleTooLong = (now = Date.now()) => IS_WEB && stampOf() > 0 && now - stampOf() >= IDLE_MS;
/** The person did something (throttled to 10 s, as the portal). An expired stamp is not revived: sign in again. */
export function stampActivity(force = false) {
  const now = Date.now();
  if (!IS_WEB || (!force && (now - stampedAt < 10000 || idleTooLong(now)))) return;
  stampedAt = now;
  writeStamp(String(now), 2592000);
}
/** In the last minute before the 60-minute sign-out: the web shows a warning (any input stamps and clears it). */
export const idleSoon = (now = Date.now()) => IS_WEB && !!PORTAL_URL && stampOf() > 0 && now - stampOf() >= IDLE_MS - 60 * 1000 && !idleTooLong(now);
/** Ends the portal session after 60 minutes without input, as an open portal page would. Returns true if it did. */
export function endIfIdle() {
  if (!PORTAL_URL || !idleTooLong()) return false;
  writeStamp('', 0);
  send('/api/auth/logout', 'POST').catch(() => {});
  onSessionEnded();
  return true;
}

async function send(path, method, body) {
  let res;
  try {
    res = await fetch(PORTAL_URL + path, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // fetch only throws when the portal can't be reached at all (no signal, no Wi-Fi).
    throw Object.assign(new Error('No internet connection. Check your signal or Wi-Fi and try again.'), { offline: true });
  }
  return { res, data: await res.json().catch(() => ({})) };
}

// Calls the portal with its session cookie, which the phone keeps after /api/auth/login.
// Throws the portal's own message, with .status (HTTP code), .data, and .sessionEnded on a 401.
export async function portalFetch(path, { method = 'GET', body } = {}) {
  const isAuth = path.startsWith('/api/auth/');
  if (!isAuth && endIfIdle()) {
    throw Object.assign(new Error('Your session ended. Please sign in again.'), { status: 401, sessionEnded: true });
  }
  if (path === '/api/auth/logout' && IS_WEB) writeStamp('', 0); // as the portal's own sign-out
  if (!isAuth && Date.now() - renewedAt > RENEW_AFTER_MS) {
    const renewal = await send('/api/auth/refresh', 'POST');
    if (renewal.res.ok) renewedAt = Date.now();
  }
  const { res, data } = await send(path, method, body);
  if (res.status === 401 && !isAuth) {
    onSessionEnded();
    throw Object.assign(new Error('Your session ended. Please sign in again.'), { status: 401, sessionEnded: true });
  }
  if (!res.ok) {
    throw Object.assign(new Error(data.error || data.message || `Portal error ${res.status}`), { status: res.status, data });
  }
  if (path === '/api/auth/login' || path === '/api/auth/set-password') { // both sign in
    renewedAt = Date.now();
    stampActivity(true); // as the portal's login page: a stamp left from days ago must not end the new session
  }
  return data;
}

// The report's pictures: the portal keeps the files, the report only lists them (`photos`). <Image> sends the session cookie too.
export const REPORT_API = '/api/scheduler/service-report';
const photoPath = (ticketId, photo) => `${REPORT_API}?job_id=${encodeURIComponent(ticketId)}&photo=${encodeURIComponent(photo.id)}`;
export const photoUri = (ticketId, photo) => photo.uri || PORTAL_URL + photoPath(ticketId, photo); // `uri`: the demo without a portal
/** The pictures with their JPEG inside (`image`, a data URL), for the print and the PDF; without it when one can't be loaded (in 20 seconds). */
export const photosWithImages = (ticketId, photos) => Promise.all(photos.map(async (p) => (
  { ...p, image: p.uri || await within(portalFetch(`${photoPath(ticketId, p)}&as=data`), 20000).then(d => d.image, () => null) })));

// Scheduler job status <-> app ticket status (labels in portal mode: see ticketUtils). Scheduled is open like
// Pending; Rescheduled is closed (the ticket moved to another day), so nothing is left to do on it.
export const STATUS_FROM_PORTAL = {
  pending: 'ASSIGNED_FSE', scheduled: 'ASSIGNED_FSE', noupdate: 'ASSIGNED_FSE',
  support: 'ONSITE', toclient: 'ONSITE', ongoing: 'ONSITE',
  fail: 'SERVICE_PENDING', success: 'CLOSED', l1done: 'CLOSED', l2done: 'CLOSED', cancel: 'CANCELLED', rescheduled: 'CANCELLED',
};

// The web's Pending with "Why pending" and a "Next visit date" (portal #159, 2026-12-09, utils/pending-visit.ts):
// the job waits for parts, a quotation or another day. Until that date it is not carried over to today; on it, it shows again.
const PENDING_REASONS = { parts: 'Waiting for parts', quotation: 'For quotation', customer: 'Customer not available', continuation: 'Continuation', others: 'Others' };
const waitsAsPending = (j) => j?.status === 'pending' && j.type !== 'leave' && j.type !== 'absent';
/** A Pending job's planned visit day (YYYY-MM-DD), as the web's visitDate(); '' when it has none. */
export const visitDateOf = (j) => {
  const v = j?.next_visit_date || '';
  return waitsAsPending(j) && /^\d{4}-\d{2}-\d{2}$/.test(v) && v > j.date ? v : '';
};
/** "Waiting for parts: Fuser ordered · Next visit Dec 15" for a job the web set to Pending with a reason; else ''. */
export const pendingTextOf = (j) => {
  if (!waitsAsPending(j) || !j.pending_reason) return '';
  const visit = visitDateOf(j);
  const when = visit ? ` · Next visit ${new Date(`${visit}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : '';
  // "Others" (also an FSE's own Pending) says nothing by itself: the note is the reason.
  if (j.pending_reason === 'others' && j.status_note) return `${j.status_note}${when}`;
  return `${PENDING_REASONS[j.pending_reason] || 'Pending'}${j.status_note ? `: ${j.status_note}` : ''}${when}`;
};

// The portal's Scheduler roles, worded as the portal shows them.
const SCHEDULER_ROLES = {
  admin: 'Scheduler Admin', service_manager: 'Service Manager', branch_service_manager: 'Branch Service Manager',
  bsm: 'Branch Service Manager', branch: 'Branch', service_coordinator: 'Service Coordinator',
  senior_fse: 'Senior FSE', junior_fse: 'Junior FSE', field_service_engineer: 'Field Service Engineer',
  trainee: 'Trainee', employee: 'Employee',
};

// The app is for the Support Scheduler team: people with Scheduler access, plus programmers and
// super admins, who can open every portal module. Only for a portal without /api/scheduler/team: the
// login answer lists the login token's access, which misses Scheduler access approved for an account
// that already had a portal login (that is kept in the portal's database only).
export function hasSchedulerAccess(portalUser) {
  return portalUser?.portalRole === 'super_admin' || portalUser?.portalRole === 'programmer'
    || (portalUser?.access || []).some(a => a.module === 'scheduler');
}

// What the person is: their Scheduler role (/team's me.role, else the login answer's), else their portal role.
export function roleLabelOf(portalUser, schedulerRole) {
  const role = schedulerRole || (portalUser?.access || []).find(a => a.module === 'scheduler')?.role;
  if (role) return SCHEDULER_ROLES[role] || role;
  if (portalUser?.portalRole === 'super_admin') return 'Super Admin';
  if (portalUser?.portalRole === 'programmer') return 'Programmer';
  return 'Scheduler user';
}

const JOB_TYPES = {
  installation: 'Installation', onsite: 'Onsite', hotline: 'Phone Support', remote: 'Remote Support', others: 'Others',
  leave: 'On Leave', absent: 'Absent',
};

export const JOB_TYPE_LABELS = JOB_TYPES;

// A Scheduler job as an app ticket. `owner` is the signed-in FSE for their own jobs (/my-jobs);
// null for the Support and Branch Manager lists (/team), where each job names its employee.
export function ticketFromJob(j, owner) {
  return oldDone(jobAsTicket(j, owner));
}

function jobAsTicket(j, owner) {
  // A web Pending with a reason waits (parts, quotation…): Pending in the app's words, not Assigned to FSE.
  const waiting = pendingTextOf(j);
  const status = waiting ? 'SERVICE_PENDING' : STATUS_FROM_PORTAL[j.status] || 'ASSIGNED_FSE';
  // A leave or absence is a person's day off, shown like the web calendar's "Leave Gerald S." chip.
  const absence = j.type === 'leave' || j.type === 'absent';
  return {
    id: j.id,
    ticketNo: absence ? JOB_TYPES[j.type] : j.jt_no ? `NetSuite# ${j.jt_no}` : 'No NetSuite #',
    jtNo: j.jt_no || '',
    clientName: absence ? j.staff_name || 'Employee' : j.customer || 'No customer name',
    customer: j.customer || '',
    clientAddress: j.location || '',
    branch: j.branch_name || '',
    branchId: j.branch_id || '',
    jobType: j.type,
    staffId: j.staff_id || '',
    endDate: j.end_date || '',
    channel: JOB_TYPES[j.type] || 'Support Scheduler',
    concernType: j.type === 'others' && j.type_other ? j.type_other : (JOB_TYPES[j.type] || j.type),
    // shortcut: the concern lives in the NetSuite case messages, not on the job; show them once the portal serves them
    concern: waiting || j.status_note || '',
    productModel: j.machine || '',
    serialNo: j.serial_no || '',
    status,
    job: j, // the Scheduler job as the portal sent it, for editing it with the web's own job API
    portalStatus: j.status, // the Scheduler's own word, e.g. noupdate (shown as No update)
    pendingReason: waiting || (status === 'SERVICE_PENDING' ? j.status_note || '' : undefined),
    nextVisitDate: visitDateOf(j),
    scheduledDate: j.end_date ? `${j.date} to ${j.end_date}` : j.date,
    assignedFSE: owner ? owner.uid : j.staff_id || null,
    assignedFSEName: owner ? owner.name : j.staff_name || '',
    createdByName: j.created_by_name || '',
    createdAt: j.created_at ? new Date(j.created_at) : new Date(),
    updatedAt: j.updated_at ? new Date(j.updated_at) : new Date(),
    history: [],
    // The FSE's service report saved on the portal (findings, fee, times, parts, notes), the same on every device.
    // The portal keeps only the report's own fields, never the status.
    ...(j.service_report || {}),
  };
}

// The Scheduler job has no contact or concern; the NetSuite case's intake message has them (the Viber/hotline
// template: AE, Date, Company, Location, Contact Person, Contact number, Machine, Concern). Read as the portal's
// messageField (netsuite-cases.ts): "Label: value", plus the lines after it up to a blank or the next label.
const LABEL = /^\s*[A-Za-z][A-Za-z #/.()]{0,30}:/;
const fieldOf = (text, labels) => {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*([A-Za-z][A-Za-z #/.()]{0,30}):\s*(.*)$/);
    if (!m || !labels.includes(m[1].trim().toUpperCase())) continue;
    const parts = [m[2]];
    for (let j = i + 1; j < lines.length && lines[j].trim() && !LABEL.test(lines[j]); j++) parts.push(lines[j]);
    return parts.join(' ').replace(/^[:\s]+/, '').replace(/\s+/g, ' ').trim();
  }
  return '';
};

/** The intake: the case's oldest message with a "Location:" line (messages come newest first). */
export const intakeMessageOf = (messages) => [...(messages || [])].reverse().find(m => /Location\s*:/i.test(m.text || ''));

/**
 * The client's contact and concern from a case's messages: { contactPerson, clientContact, clientConcern }.
 * A case without the template: the concern is the client's first message, unless it is a filled-in form (an FSE's report).
 */
export const intakeOf = (messages) => {
  const textOf = (m) => (m?.text || '').replace(/[‎‏]/g, ''); // NetSuite leaves direction marks in some text
  const intake = intakeMessageOf(messages);
  if (intake) {
    const text = textOf(intake);
    return {
      contactPerson: fieldOf(text, ['CONTACT PERSON']),
      clientContact: fieldOf(text, ['CONTACT NUMBER', 'CONTACT NO.', 'CONTACT NO', 'CONTACT #']),
      clientConcern: fieldOf(text, ['CONCERN', 'CONCERNS']),
    };
  }
  const first = textOf([...(messages || [])].reverse().find(m => m.incoming === true));
  const isForm = (first.match(new RegExp(LABEL.source, 'gm')) || []).length >= 3;
  const concern = isForm ? '' : first.replace(/\s+/g, ' ').trim();
  // The whole message stays under NetSuite Messages; the concern is its start.
  return { contactPerson: '', clientContact: '', clientConcern: concern.length > 300 ? `${concern.slice(0, 299)}…` : concern };
};
