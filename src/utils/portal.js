// Link to the ES Print portal's Support Scheduler (see NETSUITE_INTEGRATION_PLAN.md).
// EXPO_PUBLIC_PORTAL_URL empty = the app runs on its built-in demo data.
export const PORTAL_URL = (process.env.EXPO_PUBLIC_PORTAL_URL || '').replace(/\/+$/, '');

// The portal session (an ID token that lasts an hour, and a 60-minute idle limit) must be renewed.
// The portal website does it on its own; the app renews before a call once the last sign-in or
// renewal is over 25 minutes old. Left unused for over 60 minutes, the session ends (portal rule).
const RENEW_AFTER_MS = 25 * 60 * 1000;
let renewedAt = 0;
let onSessionEnded = () => {};
export const setSessionEndedHandler = (fn) => { onSessionEnded = fn; };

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
  if (path === '/api/auth/login') renewedAt = Date.now();
  return data;
}

// Scheduler job status <-> app ticket status (labels in portal mode: see ticketUtils). Scheduled is open like
// Pending; Rescheduled is closed (the ticket moved to another day), so nothing is left to do on it.
export const STATUS_FROM_PORTAL = {
  pending: 'ASSIGNED_FSE', scheduled: 'ASSIGNED_FSE', noupdate: 'ASSIGNED_FSE', ongoing: 'ONSITE',
  fail: 'SERVICE_PENDING', success: 'CLOSED', cancel: 'CANCELLED', rescheduled: 'CANCELLED',
};
export const STATUS_TO_PORTAL = {
  ASSIGNED_FSE: 'pending', ONSITE: 'ongoing', SERVICE_PENDING: 'fail', CLOSED: 'success',
};

// The portal's Scheduler roles, worded as the portal shows them.
const SCHEDULER_ROLES = {
  admin: 'Scheduler Admin', service_manager: 'Service Manager', branch_service_manager: 'Branch Service Manager',
  bsm: 'Branch Service Manager', branch: 'Branch', service_coordinator: 'Service Coordinator',
  senior_fse: 'Senior FSE', junior_fse: 'Junior FSE', field_service_engineer: 'Field Service Engineer',
  trainee: 'Trainee', employee: 'Employee',
};

// The app is for the Support Scheduler team: people with Scheduler access, plus programmers and
// super admins, who can open every portal module. Read from the login answer; the portal still
// checks access on every call.
export function hasSchedulerAccess(portalUser) {
  return portalUser?.portalRole === 'super_admin' || portalUser?.portalRole === 'programmer'
    || (portalUser?.access || []).some(a => a.module === 'scheduler');
}

// What the person is, from the portal's login answer: their Scheduler role, else their portal role.
export function roleLabelOf(portalUser) {
  const role = (portalUser?.access || []).find(a => a.module === 'scheduler')?.role;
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
  const status = STATUS_FROM_PORTAL[j.status] || 'ASSIGNED_FSE';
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
    concern: j.status_note || '',
    productModel: j.machine || '',
    serialNo: j.serial_no || '',
    status,
    job: j, // the Scheduler job as the portal sent it, for editing it with the web's own job API
    portalStatus: j.status, // the Scheduler's own word, e.g. noupdate (shown as No update)
    pendingReason: status === 'SERVICE_PENDING' ? j.status_note || '' : undefined,
    scheduledDate: j.end_date ? `${j.date} to ${j.end_date}` : j.date,
    assignedFSE: owner ? owner.uid : j.staff_id || null,
    assignedFSEName: owner ? owner.name : j.staff_name || '',
    createdByName: j.created_by_name || '',
    createdAt: j.created_at ? new Date(j.created_at) : new Date(),
    updatedAt: j.updated_at ? new Date(j.updated_at) : new Date(),
    history: [],
  };
}
