// Link to the ES Print portal's Support Scheduler (see NETSUITE_INTEGRATION_PLAN.md).
// EXPO_PUBLIC_PORTAL_URL empty = the app runs on its built-in demo data.
export const PORTAL_URL = (process.env.EXPO_PUBLIC_PORTAL_URL || '').replace(/\/+$/, '');

// Calls the portal with its session cookie, which the phone keeps after /api/auth/login.
// Throws with the portal's own error message.
export async function portalFetch(path, { method = 'GET', body } = {}) {
  const res = await fetch(PORTAL_URL + path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || `Portal error ${res.status}`);
  return data;
}

// Scheduler job status <-> app ticket status. The app has no "Cancelled", so a cancelled job shows as closed.
export const STATUS_FROM_PORTAL = {
  pending: 'ASSIGNED_FSE', noupdate: 'ASSIGNED_FSE', ongoing: 'ONSITE',
  fail: 'SERVICE_PENDING', success: 'CLOSED', cancel: 'CLOSED',
};
export const STATUS_TO_PORTAL = {
  ASSIGNED_FSE: 'pending', ONSITE: 'ongoing', SERVICE_PENDING: 'fail', CLOSED: 'success',
};

const JOB_TYPES = {
  installation: 'Installation', onsite: 'Onsite', hotline: 'Phone Support', remote: 'Remote Support', others: 'Others',
};

// A Scheduler job (GET /api/scheduler/my-jobs) as an app ticket. Every job returned is the signed-in FSE's.
export function ticketFromJob(j, user) {
  const status = STATUS_FROM_PORTAL[j.status] || 'ASSIGNED_FSE';
  return {
    id: j.id,
    ticketNo: j.jt_no ? `NetSuite# ${j.jt_no}` : 'No NetSuite #',
    jtNo: j.jt_no || '',
    clientName: j.customer || 'No customer name',
    clientAddress: j.location || '',
    branch: j.branch_name || '',
    concernType: j.type === 'others' && j.type_other ? j.type_other : (JOB_TYPES[j.type] || j.type),
    // shortcut: the concern lives in the NetSuite case messages, not on the job; show them once the portal serves them
    concern: j.status_note || '',
    productModel: j.machine || '',
    serialNo: j.serial_no || '',
    status,
    pendingReason: status === 'SERVICE_PENDING' ? j.status_note || '' : undefined,
    scheduledDate: j.end_date ? `${j.date} to ${j.end_date}` : j.date,
    assignedFSE: user.uid,
    assignedFSEName: user.name,
    createdByName: j.created_by_name || '',
    createdAt: j.created_at ? new Date(j.created_at) : new Date(),
    updatedAt: j.updated_at ? new Date(j.updated_at) : new Date(),
    history: [],
  };
}
