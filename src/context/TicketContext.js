import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';
import { PORTAL_URL, IS_WEB, REPORT_API, portalFetch, ticketFromJob, intakeOf } from '../utils/portal';
import { photosOf } from '../utils/pricing';
import { reportsKeyOf, withReport, staleReportIds, trimReport, changedReport, unsentOf, afterSend, netsuiteReportText, portalStatusFor } from '../utils/reports';

// Offline (an FSE on site without signal): their last jobs list and the case messages read are kept on the phone, so
// tickets, notes and client details still open. Per person; removed when they sign out or their session ends.
const jobsKeyOf = (uid) => `@techsupport_jobs:${uid}`;
const msgsKeyOf = (uid) => `@techsupport_case_msgs:${uid}`;
const pad = (n) => String(n).padStart(2, '0');
/** "2026-12-08 14:05" in the phone's time (fmtMsgDate's input). */
const localStamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const OPEN_STATUSES = ['ASSIGNED_FSE', 'ONSITE', 'SERVICE_PENDING'];
const caseOf = (t) => (t.jtNo || '').replace(/\D/g, '');
// The client's contact person, number and concern, read from the case's intake message (the job has none).
const withIntake = (t, messages) => (messages ? { ...t, ...intakeOf(messages) } : t);

// Parts catalog from NetSuite
export const PARTS_CATALOG = [
  { code: 'ESPMI-0001', name: 'Thermal Print Head', category: 'Printer Parts', unit: 'pcs' },
  { code: 'ESPMI-0002', name: 'Paper Feed Roller', category: 'Printer Parts', unit: 'pcs' },
  { code: 'ESPMI-0003', name: 'Power Supply Board', category: 'Electronics', unit: 'pcs' },
  { code: 'ESPMI-0003B', name: 'Power Supply Board (Backup)', category: 'Electronics', unit: 'pcs' },
  { code: 'ESPMI-0004', name: 'Network Interface Card', category: 'Electronics', unit: 'pcs' },
  { code: 'ESPMI-0005', name: 'Ink Cartridge Black', category: 'Consumables', unit: 'pcs' },
  { code: 'ESPMI-0006', name: 'Ink Cartridge Color', category: 'Consumables', unit: 'set' },
  { code: 'ESPMI-0007', name: 'Toner Cartridge', category: 'Consumables', unit: 'pcs' },
  { code: 'ESPMI-0008', name: 'Fuser Unit', category: 'Printer Parts', unit: 'pcs' },
  { code: 'ESPMI-0009', name: 'Drum Unit', category: 'Printer Parts', unit: 'pcs' },
  { code: 'ESPMI-0010', name: 'Maintenance Kit', category: 'Consumables', unit: 'set' },
];

const TicketContext = createContext({});

const INITIAL_TICKETS = [
  {
    id: 't1',
    ticketNo: 'TKT-20260915-0001',
    clientName: 'ABC Corporation',
    clientEmail: 'abc@demo.com',
    contactPerson: 'Ricardo dela Vega',
    clientContact: '09171234567',
    clientAddress: '123 Rizal St., Makati City',
    channel: 'Support Hotline',
    concernType: 'Hardware Issue',
    concern: 'Printer not working, paper jam error keeps appearing even after clearing.',
    productModel: 'HP LaserJet Pro M404n',
    serialNo: 'PHBBJ12345',
    status: 'PENDING_ACCOUNTING',
    createdByName: 'Maria Santos',
    createdAt: new Date('2026-09-15T08:00:00'),
    updatedAt: new Date('2026-09-15T08:00:00'),
    assignedFSE: null,
    assignedFSEName: null,
    scheduledDate: null,
    history: [
      { status: 'OPEN', note: 'Ticket created by Support', by: 'Maria Santos', at: '2026-09-15T08:00:00' }
    ],
  },
  {
    id: 't2',
    ticketNo: 'TKT-20260915-0002',
    clientName: 'XYZ Trading',
    clientEmail: 'xyz@demo.com',
    contactPerson: 'Elena Macaraeg',
    clientContact: '09281234567',
    clientAddress: '456 Mabini Ave., Quezon City',
    channel: 'SMS/PMS',
    concernType: 'Network Problem',
    concern: 'Cannot connect to network, all workstations are offline since this morning.',
    productModel: 'Cisco Router RV340',
    serialNo: 'CSC98765',
    status: 'IN_ASSESSMENT',
    createdByName: 'Maria Santos',
    createdAt: new Date('2026-09-14T10:30:00'),
    updatedAt: new Date('2026-09-14T14:00:00'),
    assignedFSE: null,
    assignedFSEName: null,
    scheduledDate: null,
    history: [
      { status: 'OPEN', note: 'Ticket created by Support', by: 'Maria Santos', at: '2026-09-14T10:30:00' },
      { status: 'PENDING_ACCOUNTING', note: 'Forwarded for accounting approval', by: 'Maria Santos', at: '2026-09-14T11:00:00' },
      { status: 'IN_ASSESSMENT', note: 'Approved by Branch Manager - forwarded for Technical Assessment', by: 'Jose Reyes', at: '2026-09-14T14:00:00' },
    ],
  },
  {
    id: 't3',
    ticketNo: 'TKT-20260914-0003',
    clientName: 'DEF Enterprises',
    clientEmail: 'def@demo.com',
    contactPerson: 'Marlon Reyes',
    clientContact: '09391234567',
    clientAddress: '789 Luna Blvd., Pasig City',
    channel: 'AE/Sales',
    concernType: 'Software Issue',
    concern: 'POS system crashes every time a transaction is processed.',
    productModel: 'POS Terminal V2',
    serialNo: 'POS11223',
    status: 'ASSIGNED_FSE',
    createdByName: 'Maria Santos',
    createdAt: new Date('2026-09-13T09:00:00'),
    updatedAt: new Date('2026-09-14T09:00:00'),
    assignedFSE: '3',
    assignedFSEName: 'Juan dela Cruz',
    scheduledDate: 'September 16, 2026',
    history: [
      { status: 'OPEN', note: 'Ticket created by Support', by: 'Maria Santos', at: '2026-09-13T09:00:00' },
      { status: 'PENDING_ACCOUNTING', note: 'Forwarded for accounting approval', by: 'Maria Santos', at: '2026-09-13T09:30:00' },
      { status: 'IN_ASSESSMENT', note: 'Approved by Branch Manager', by: 'Jose Reyes', at: '2026-09-13T11:00:00' },
      { status: 'ESCALATED', note: 'Escalated for Onsite Service', by: 'Jose Reyes', at: '2026-09-13T14:00:00' },
      { status: 'ASSIGNED_FSE', note: 'Assigned to FSE: Juan dela Cruz | Scheduled: September 16, 2026', by: 'Jose Reyes', at: '2026-09-14T09:00:00' },
    ],
  },
  {
    id: 't4',
    ticketNo: 'TKT-20260913-0004',
    clientName: 'GHI Company',
    clientEmail: 'ghi@demo.com',
    contactPerson: 'Analiza Santos',
    clientContact: '09501234567',
    clientAddress: '321 Burgos St., Mandaluyong',
    channel: 'Support Hotline',
    concernType: 'Maintenance',
    concern: 'Requesting for preventive maintenance of all office equipment.',
    productModel: 'Various',
    serialNo: 'N/A',
    status: 'CLOSED',
    createdByName: 'Maria Santos',
    createdAt: new Date('2026-09-10T08:00:00'),
    updatedAt: new Date('2026-09-13T16:00:00'),
    assignedFSE: '3',
    assignedFSEName: 'Juan dela Cruz',
    scheduledDate: 'September 13, 2026',
    closedBy: 'Juan dela Cruz',
    serviceFindings: 'All equipment cleaned and checked. Replaced toner on 2 printers. Network cables re-terminated.',
    history: [
      { status: 'OPEN', note: 'Ticket created', by: 'Maria Santos', at: '2026-09-10T08:00:00' },
      { status: 'ASSIGNED_FSE', note: 'Assigned to Juan dela Cruz', by: 'Jose Reyes', at: '2026-09-11T09:00:00' },
      { status: 'ONSITE', note: 'FSE Juan dela Cruz started onsite service', by: 'Juan dela Cruz', at: '2026-09-13T09:00:00' },
      { status: 'CLOSED', note: 'Service completed. All equipment maintained.', by: 'Juan dela Cruz', at: '2026-09-13T16:00:00' },
    ],
  },
];

export const TicketProvider = ({ children }) => {
  const { user, userRole, viewAs } = useAuth();
  const [tickets, setTickets] = useState(PORTAL_URL ? [] : INITIAL_TICKETS);
  // The list after signing in or switching View as is on its way: screens show a spinner, not "No orders".
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [portalNotice, setPortalNotice] = useState('');
  // When the list on screen is the one kept on the phone (no internet): when it was saved, "2026-12-08 14:05".
  const [offlineSince, setOfflineSince] = useState(null);
  // Support and Branch Manager (portal mode): the people, branches and all jobs (leave included, for who is free).
  const [team, setTeam] = useState({ staff: [], branches: [], jobs: [], me: null });

  // Status changes the portal has not accepted yet (no signal, session ended), kept on the phone
  // per FSE and job (latest wins) and sent again before the jobs load.
  const pendingKey = `@techsupport_pending_saves:${user?.uid}`;
  const readPending = async () => JSON.parse((await AsyncStorage.getItem(pendingKey)) || '{}');
  const writePending = (p) => AsyncStorage.setItem(pendingKey, JSON.stringify(p));
  // `label` names the ticket in a message: it can be off the list by then.
  const labelOf = (t) => [t?.jtNo && `NetSuite# ${t.jtNo.replace(/^#/, '')}`, t?.customer].filter(Boolean).join(', ') || 'A ticket';
  const sendSave = ({ label, ...save }) => portalFetch('/api/scheduler/my-jobs', { method: 'PATCH', body: save });
  // A 4xx will never succeed (bad status, not on the job any more, a ticket the office cancelled): dropped, not retried.
  const isPermanent = (e) => !e.sessionEnded && e.status >= 400 && e.status < 500;
  // The ticket itself changed since the list was loaded (cancelled, given to someone else): load it again.
  const isOutdated = (e) => [403, 404, 409].includes(e.status);

  const reportsKey = reportsKeyOf(user?.uid);
  // One write at a time, so two quick changes to a job both stay; a read waits for the writes before it.
  const reportQueue = useRef(Promise.resolve());
  const changeReports = (change) => {
    const key = reportsKey;
    reportQueue.current = reportQueue.current.then(async () => {
      const all = JSON.parse((await AsyncStorage.getItem(key)) || '{}');
      if (change(all) !== false) await AsyncStorage.setItem(key, JSON.stringify(all));
    }).catch(() => {});
    return reportQueue.current;
  };
  const readReports = async () => {
    await reportQueue.current;
    return JSON.parse((await AsyncStorage.getItem(reportsKey).catch(() => null)) || '{}');
  };
  const keepReport = (id, fields) => {
    if (!PORTAL_URL || !user) return;
    const label = labelOf(getTicket(id));
    changeReports((all) => { all[id] = { ...changedReport(all[id], fields), label }; }).then(() => flushReports()).catch(() => {});
  };

  // Kept details the portal has not taken yet (PATCH /my-jobs { id, report }): sent at once, with each load, and
  // every minute while any wait. Not on the job: kept unsent and sent again once the job is back in the list
  // (withReports). Another 4xx never will be taken: kept on this phone only. The FSE is told once.
  const flushingReports = useRef(false);
  const flushReports = async () => {
    if (!PORTAL_URL || !user || viewAs || flushingReports.current) return;
    flushingReports.current = true;
    try {
      for (let pass = 0; pass < 3; pass++) {   // a change made while sending goes on the next pass
        const todo = Object.entries(await readReports()).filter(([, r]) => r.notOn !== true).map(([id, r]) => [id, unsentOf(r), r]).filter(([, sent]) => sent);
        if (!todo.length) break;
        for (const [id, sent, r] of todo) {
          let error = null, refused = null;
          try {
            const answer = await portalFetch('/api/scheduler/my-jobs', { method: 'PATCH', body: { id, report: sent } });
            if (answer.priceRefused) refused = answer;
          } catch (e) {
            if (!isPermanent(e)) return;   // no signal or session ended: next time
            error = e;
          }
          const notOn = !!error && isOutdated(error);
          // The portal kept other prices: those go back on the ticket, unless they were changed here again while sending.
          const keptPrices = (x) => (refused && x.pricing?.at === sent.pricing.at ? { ...x, pricing: refused.pricing, esignToken: refused.esignToken } : x);
          await changeReports((all) => {
            if (!all[id]) return false;
            all[id] = notOn ? { ...all[id], notOn } : keptPrices(afterSend(all[id], sent, !!error));
            const ns = all[id].netsuiteReport;
            if (refused && ns && !ns.sentAt) all[id].netsuiteReport = { ...ns, text: netsuiteReportText({ ...getTicket(id), ...all[id] }) };
          });
          if (refused) {
            setTickets(prev => prev.map(t => (t.id === id ? keptPrices(t) : t)));
            Alert.alert('Prices not changed', `${r.label || 'A ticket'}: ${refused.priceRefused === 'signed'
              ? 'the client already signed this report, so its prices stay as they were signed.'
              : 'a newer price check was saved from another phone. Please check the prices.'}`);
          }
          if (error && !r.notOn && userRole === 'fse') {
            Alert.alert('Report not saved to the portal', `${r.label || 'A ticket'}: ${error.message}\n\nWhat you filled in stays on this phone${notOn ? ' and is sent once you are on the ticket again' : ''}. Please tell the office.`);
          }
        }
      }
      await flushNetsuite();
    } finally {
      flushingReports.current = false;
    }
  };
  // A Done's report for the NetSuite case (kept with the job's details as `netsuiteReport`): sent once, again while
  // there is no signal; a refusal the portal explains (no access, locked case, NetSuite error) is told once, not retried.
  const flushNetsuite = async () => {
    for (const [id, r] of Object.entries(await readReports())) {
      const ns = r.netsuiteReport;
      if (!ns || ns.sentAt || ns.error) continue;
      let result;
      try {
        await addCaseReport(ns.caseNo, ns.text, ns.fields);
        result = { sentAt: Date.now() };
      } catch (e) {
        // No signal, session ended, a host error page or NetSuite slow: next time (the portal skips a report already there).
        if (e.sessionEnded || !e.data?.error || e.status === 504) return;
        result = { error: e.message };
        Alert.alert('Report not added to NetSuite', `Case ${ns.caseNo}: ${e.message}\n\nThe ticket is closed. Add the report from the ticket's NetSuite messages, or in NetSuite.`);
      }
      await changeReports((all) => {
        if (all[id]?.netsuiteReport?.text !== ns.text) return false;   // a newer Done came while sending: that one goes next
        all[id] = { ...all[id], netsuiteReport: { ...ns, ...result } };
      });
    }
  };
  /** The list with each job's kept details on top (withReport; `before` = the kept copies when the list was asked for);
   *  old copies of jobs no longer in the person's own list, and what the portal has too, leave the phone. */
  const withReports = async (list, before) => {
    const reports = await readReports();
    if (!viewAs && Object.keys(reports).length) {
      changeReports((all) => {
        staleReportIds(all, list.map(t => t.id)).forEach(id => delete all[id]);
        if (!before) return;                       // the list kept on the phone: nothing new from the portal
        for (const t of list) {
          if (!all[t.id]) continue;
          const rest = trimReport(all[t.id], t.job?.service_report, before[t.id]);
          if (rest) all[t.id] = rest.notOn ? { ...rest, notOn: 'retry' } : rest;   // in the list again: worth sending again
          else delete all[t.id];
        }
      });
    }
    return list.map(t => withReport(t, reports[t.id], before?.[t.id]));
  };

  // The person is told when the portal refuses one. True when the list on screen needs a reload then.
  const flushing = useRef(false);
  const flushPending = async () => {
    if (flushing.current) return false;
    flushing.current = true;
    try {
      const pending = await readPending();
      const sent = [], refused = [];
      let outdated = false;
      for (const save of Object.values(pending)) {
        // Changed or sent meanwhile: this older status must not land on top.
        if (JSON.stringify((await readPending())[save.id]) !== JSON.stringify(save)) continue;
        try {
          await sendSave(save);
          sent.push(save);
        } catch (e) {
          if (!isPermanent(e)) break;
          sent.push(save);
          refused.push(save.label && !e.message.includes(save.label) ? `${save.label}: ${e.message}` : e.message);
          outdated = outdated || isOutdated(e);
        }
      }
      if (!sent.length) return false;
      // Read again before writing: a newer save for a job may have been kept while these were sending.
      const now = await readPending();
      for (const s of sent) if (JSON.stringify(now[s.id]) === JSON.stringify(s)) delete now[s.id];
      await writePending(now);
      if (refused.length) Alert.alert('Not saved to the portal', `An update kept on this phone was not accepted.\n\n${refused.join('\n\n')}`);
      return outdated;
    } finally {
      flushing.current = false;
    }
  };

  // Send kept saves by themselves: when the app comes back to the screen, and every minute while any wait.
  useEffect(() => {
    if (!PORTAL_URL || !user || viewAs) return;
    const retry = async () => {
      if (Object.keys(await readPending()).length && await flushPending().catch(() => false)) loadJobs();
      flushReports().catch(() => {});
    };
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') retry(); });
    const timer = setInterval(retry, 60 * 1000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [user?.uid, userRole, viewAs]);

  const NOT_ON_STAFF = "Your name is not on the Scheduler's staff list, so no jobs can be shown. Ask your Service Manager to add you.";

  // The NetSuite case status of each ticket, read through the portal like the web Scheduler does
  // (open to everyone with Scheduler access). Loaded after the list so a slow NetSuite never holds it up.
  // shortcut: the portal answers at most 600 case numbers per call; split the call if a list ever has more
  const loadCaseStatuses = async (list) => {
    const nos = [...new Set(list.map(t => t.jtNo.replace(/\D/g, '')).filter(Boolean))];
    if (!nos.length) return;
    try {
      const { statuses = {} } = await portalFetch(`/api/scheduler/netsuite-cases?status=${nos.join(',')}`);
      setTickets(prev => prev.map(t => {
        const ns = statuses[t.jtNo.replace(/\D/g, '')];
        return ns ? { ...t, nsStatus: ns } : t;
      }));
      // Kept with the FSE's own list on the phone, so 🔒 Closed in NetSuite still shows without signal.
      if (userRole === 'fse' && !viewAs && !IS_WEB) {
        const kept = JSON.parse((await AsyncStorage.getItem(jobsKeyOf(user.uid))) || 'null');
        if (kept?.jobs) await AsyncStorage.setItem(jobsKeyOf(user.uid), JSON.stringify({ ...kept, statuses }));
      }
    } catch { /* NetSuite not set up on this portal, or not reachable: the tickets show without it */ }
  };

  // shortcut: no push when a manager assigns a job; people pull down to refresh until push notifications are added
  /** `wait.over` set meanwhile: the caller went on without this list, which is then older than what is on screen. */
  const loadJobs = async (wait) => {
    try {
      await flushPending();
      const before = await readReports(); // these may reach the portal after it has answered the list below
      flushReports().catch(() => {});
      let list;
      if (userRole === 'fse' && !viewAs) {
        const { jobs, staffId } = await portalFetch('/api/scheduler/my-jobs');
        list = (jobs || []).map(j => ticketFromJob(j, user));
        setPortalNotice(staffId ? '' : NOT_ON_STAFF);
        // Kept for use without signal, on phones only: a browser can be a shared PC, and the web page needs signal anyway.
        if (!IS_WEB) AsyncStorage.setItem(jobsKeyOf(user.uid), JSON.stringify({ at: localStamp(), jobs: jobs || [] })).catch(() => {});
      } else {
        // Viewing as someone also loads the manager's own list; an FSE's view keeps only their jobs
        // (main employee or companion), the way /my-jobs picks them.
        const data = await portalFetch('/api/scheduler/team');
        setTeam({ staff: data.staff || [], branches: data.branches || [], jobs: data.jobs || [], me: data.me || null });
        // Leave and absences show too, as on the web calendar (each person's own entry).
        let jobs = data.jobs || [];
        const asFse = viewAs?.role === 'fse';
        if (asFse) jobs = jobs.filter(j => j.staff_id === viewAs.staffId || (j.extra_staff_ids || []).includes(viewAs.staffId));
        list = jobs.map(j => ticketFromJob(j, asFse ? user : null));
        setPortalNotice(userRole === 'support' && !viewAs && !data.me?.staffId ? NOT_ON_STAFF : '');
      }
      if (wait?.over) return;
      setOfflineSince(null);
      list = await withReports(list, before);
      setTickets(list);
      loadCaseStatuses(list);
      // An FSE's list (theirs, or viewed as them): the case messages give the cards the client's contact and concern.
      // shortcut: Support and Branch Manager lists (every team ticket) get them only when a ticket is opened
      if (userRole === 'fse') keepCaseMessages(list).catch(() => {});
      return list; // nothing when it could not be loaded
    } catch (e) {
      if (e.data?.noAccess) { setTickets([]); setPortalNotice(e.message); return; }
      if (e.offline && userRole === 'fse' && !viewAs && await showKeptList().catch(() => false)) return;
      if (!e.sessionEnded) Alert.alert('Could not load the tickets', e.message);
    }
  };

  // No internet: the list on screen stays; on a fresh start it is the one kept by the last load, with the status
  // changes still waiting to be sent on top. False when this phone has none.
  const showKeptList = async () => {
    const kept = JSON.parse((await AsyncStorage.getItem(jobsKeyOf(user.uid)).catch(() => null)) || 'null');
    if (!kept?.jobs) return false;
    const pending = await readPending().catch(() => ({}));
    const withPending = kept.jobs.map(j => {
      const p = pending[j.id];
      return p ? { ...j, status: p.status, status_note: p.status_note || j.status_note, pending_reason: p.pending_reason || j.pending_reason } : j;
    });
    const msgs = await readKeptMessages();
    const list = await withReports(withPending.map(j => ticketFromJob(j, user)).map(t => withIntake(t, msgs[caseOf(t)]))
      .map(t => (kept.statuses?.[caseOf(t)] ? { ...t, nsStatus: kept.statuses[caseOf(t)] } : t)));
    setTickets(prev => (prev.length ? prev : list));
    setOfflineSince(kept.at);
    return true;
  };

  // The case messages of the open tickets, kept for offline and read for the client's contact and concern on the
  // cards. Only cases not kept yet are read (one NetSuite call
  // each); opening a ticket with signal reads its messages again and refreshes the kept copy. Closed tickets' messages leave the phone.
  const readKeptMessages = async () => JSON.parse((await AsyncStorage.getItem(msgsKeyOf(user.uid)).catch(() => null)) || '{}');
  const keepCaseMessages = async (list) => {
    const open = [...new Set(list.filter(t => OPEN_STATUSES.includes(t.status)).map(t => (t.jtNo || '').replace(/\D/g, '')).filter(Boolean))];
    const all = await readKeptMessages();
    const kept = Object.fromEntries(Object.entries(all).filter(([no]) => open.includes(no)));
    const showIntakes = () => setTickets(prev => prev.map(t => withIntake(t, kept[caseOf(t)])));
    showIntakes(); // the kept ones at once; the rest after the reads below
    for (const no of open) {
      if (kept[no]) continue;
      try {
        kept[no] = (await portalFetch(`/api/scheduler/netsuite-cases?messages=${no}`)).messages || [];
      } catch { /* NetSuite not set up or not reachable: read when the ticket is opened */ }
    }
    showIntakes();
    // Not after a sign-out during the reads: the client details must leave the phone then.
    if (signedInUid.current === user.uid && !IS_WEB) AsyncStorage.setItem(msgsKeyOf(user.uid), JSON.stringify(kept)).catch(() => {});
  };

  const signedInUid = useRef(null);
  const loadSeq = useRef(0);
  useEffect(() => {
    if (!PORTAL_URL) return;
    if (!user) {
      setTickets([]);
      setOfflineSince(null);
      // Signed out (or session ended): the client details kept for offline leave the phone too.
      if (signedInUid.current) AsyncStorage.multiRemove([jobsKeyOf(signedInUid.current), msgsKeyOf(signedInUid.current)]).catch(() => {});
      signedInUid.current = null;
      return;
    }
    signedInUid.current = user.uid;
    const seq = ++loadSeq.current; // only the latest load ends the spinner
    setLoadingJobs(true);
    loadJobs().finally(() => { if (seq === loadSeq.current) setLoadingJobs(false); });
  }, [user?.uid, userRole, viewAs?.staffId]);

  const viewOnlyMessage = () => `You are viewing ${viewAs.name}'s screens, so nothing is saved. Tap Exit on the bar at the bottom to work as yourself.`;

  // Support and Branch Manager actions on the portal Scheduler (/api/scheduler/team). They throw the
  // portal's message so the screen can show it, and reload the list on success.
  // Refused because someone else changed the ticket (409): the list is loaded again too, so it opens as it is now.
  const reloadIfChanged = async (e) => { if (e.status === 409) await loadJobs(); throw e; };
  const sendTeam = async (method, body) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    const result = await portalFetch('/api/scheduler/team', { method, body }).catch(reloadIfChanged);
    await loadJobs();
    return result;
  };
  const createTicket = (body) => sendTeam('POST', body);
  // `was`: the ticket's employee, date and status when Move was opened; the portal keeps what the office changed since.
  const assignTicket = (id, staffId, date, was) => sendTeam('PATCH', { id, staff_id: staffId, date, was });
  const lookupCase = async (caseNo) => (await portalFetch(`/api/scheduler/team?case=${encodeURIComponent(caseNo)}`)).case;
  // Cases matching what is typed so far (a portal without ?q answers with jobs, so: no list).
  const searchCases = async (text) => (await portalFetch(`/api/scheduler/team?q=${encodeURIComponent(text)}`)).cases || [];
  // The web Scheduler's 🔒 Close Case: the portal sets the case's status to CLOSED in NetSuite with the
  // closer's own NetSuite token (it refuses anyone without one) and logs it. Never while viewing as someone.
  // Branch Managers are the web Scheduler's job editors: they save and delete with its own job API
  // (/api/scheduler/jobs), so the web's rules and fields apply in the app too.
  const saveJob = async (job) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    const result = await portalFetch('/api/scheduler/jobs', { method: 'POST', body: job }).catch(reloadIfChanged);
    await loadJobs();
    return result;
  };
  const deleteJob = async (id) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    await portalFetch(`/api/scheduler/jobs?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadJobs();
  };
  // The NetSuite case's messages (the web ticket's Report panel): concern, contact, updates. Job editors only.
  // An FSE without internet gets the messages kept on the phone (keepCaseMessages), if any.
  const caseMessages = async (jtNo) => {
    const keeps = userRole === 'fse' && !IS_WEB; // phones only, as the jobs copy
    try {
      const messages = (await portalFetch(`/api/scheduler/netsuite-cases?messages=${encodeURIComponent(jtNo)}`)).messages || [];
      // A fresh read replaces the kept copy, so the site without signal shows the latest (only open tickets' cases are kept).
      if (keeps) readKeptMessages().then(all => jtNo in all && AsyncStorage.setItem(msgsKeyOf(user.uid), JSON.stringify({ ...all, [jtNo]: messages }))).catch(() => {});
      setTickets(prev => prev.map(t => (caseOf(t) === jtNo ? withIntake(t, messages) : t)));
      return messages;
    } catch (e) {
      const kept = e.offline && keeps ? (await readKeptMessages())[jtNo] : null;
      if (kept) return kept;
      throw e;
    }
  };

  // Add report (the web Report panel's box, portal #149): an internal reply on the case, never sent to the customer.
  // The portal checks again that a technician is on a ticket with this case.
  const addCaseReport = async (caseNo, text, serviceReport) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    return portalFetch('/api/scheduler/netsuite-cases', { method: 'POST', body: { action: 'report', caseNo, text, serviceReport } });
  };

  const closeNetsuiteCase = async (ticket) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    const caseNo = ticket.jtNo.replace(/\D/g, '');
    const result = await portalFetch('/api/scheduler/netsuite-cases', { method: 'POST', body: { action: 'close', caseNo } });
    if (result.status) setTickets(prev => prev.map(t => (t.jtNo.replace(/\D/g, '') === caseNo ? { ...t, nsStatus: result.status } : t)));
    return result;
  };

  const addTicket = (ticketData) => {
    const newTicket = {
      id: `t${Date.now()}`,
      ...ticketData,
      createdAt: new Date(),
      updatedAt: new Date(),
      history: [
        { status: 'OPEN', note: 'Ticket created by Support', by: ticketData.createdByName, at: new Date().toISOString() }
      ],
    };
    setTickets(prev => [newTicket, ...prev]);
    return newTicket;
  };

  const updateTicket = (ticketId, updates, historyEntry) => {
    if (viewAs) { Alert.alert('View only', viewOnlyMessage()); return; }
    const current = getTicket(ticketId);
    const portalStatus = portalStatusFor(updates.status, { ...current, ...updates }, userRole);
    // A new reason is sent too: a job not started yet can already be Pending.
    if (PORTAL_URL && portalStatus && (portalStatus !== current?.portalStatus || updates.pendingReason)) {
      // An FSE's reason is its own words: "Others" on the web, with the reason as the note.
      const save = { id: ticketId, status: portalStatus, status_note: updates.pendingReason, ...(portalStatus === 'pending' && { pending_reason: 'others' }) };
      sendSave(save)
        .then(async () => {
          // An older failed save for this job must not overwrite this one later.
          const pending = await readPending();
          if (pending[ticketId]) { delete pending[ticketId]; await writePending(pending); }
        })
        .catch(async (e) => {
          if (isPermanent(e)) { Alert.alert('Not saved to the portal', e.message); if (isOutdated(e)) loadJobs(); return; }
          const pending = await readPending();
          pending[ticketId] = { ...save, label: labelOf(current) };
          await writePending(pending);
          if (!e.sessionEnded) {
            Alert.alert('Saved on this phone', e.offline
              ? "No internet right now. This update is kept on this phone and sent by itself when you're back online."
              : 'The portal could not take it right now. This update is kept on this phone and sent again by itself.');
          }
        });
    }
    // The status (and its note) is the portal's; everything else is kept on the phone, except the client's signature
    // (an image: the portal keeps it and the summary reads it again).
    const { status, pendingReason, signatureUri, ...details } = updates;
    const prevHistory = getTicket(ticketId)?.history || [];
    // An FSE's Done with an Action also goes on the NetSuite case as a report (flushNetsuite), for those the portal allows.
    const caseNo = (getTicket(ticketId)?.jtNo || '').replace(/\D/g, '');
    if (status === 'CLOSED' && details.serviceFindings && user?.canAddReports && caseNo) {
      details.netsuiteReport = {
        caseNo,
        text: netsuiteReportText({ ...getTicket(ticketId), ...updates }),
        // The case's Service Report fields (portal 2026-12-14; an older portal ignores them).
        fields: {
          diagnostic: details.diagnosticDone, action_done: details.serviceFindings,
          recommendation: details.recommendation || '',  // '' clears an earlier visit's
        },
      };
    }
    keepReport(ticketId, historyEntry ? { ...details, history: [...prevHistory, historyEntry] } : details);
    setTickets(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        ...updates,
        ...(portalStatus && { portalStatus }),
        updatedAt: new Date(),
        history: historyEntry ? [...(t.history || []), historyEntry] : (t.history || []),
      };
    }));
  };

  const addPartsRequest = (ticketId, partsRequest) => {
    if (viewAs) { Alert.alert('View only', viewOnlyMessage()); return; }
    keepReport(ticketId, { partsRequests: [...(getTicket(ticketId)?.partsRequests || []), partsRequest] });
    setTickets(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        partsRequests: [...(t.partsRequests || []), partsRequest],
        updatedAt: new Date(),
      };
    }));
  };

  const addBudgetRequest = (ticketId, budgetRequest) => {
    if (viewAs) { Alert.alert('View only', viewOnlyMessage()); return; }
    keepReport(ticketId, { budgetRequests: [...(getTicket(ticketId)?.budgetRequests || []), budgetRequest] });
    setTickets(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        budgetRequests: [...(t.budgetRequests || []), budgetRequest],
        updatedAt: new Date(),
      };
    }));
  };

  // The report's pictures go straight to the portal (never kept to send later): without signal the error says so, and the
  // picture is still in the phone's gallery. The portal answers with the ticket's pictures as they are now.
  const changePhotos = async (ticketId, path, options, demoPhotos) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    const photos = PORTAL_URL ? (await portalFetch(path, options)).photos : demoPhotos(photosOf(getTicket(ticketId) || {}));
    setTickets(prev => prev.map(t => (t.id === ticketId ? { ...t, photos } : t)));
  };
  const addReportPhoto = (ticketId, kind, image) => changePhotos(ticketId, REPORT_API, { method: 'POST', body: { job_id: ticketId, kind, image } },
    (now) => [...now, { id: String(Date.now()), kind, by: user.name, uri: image }]);
  const removeReportPhoto = (ticketId, photoId) => changePhotos(ticketId, `${REPORT_API}?job_id=${encodeURIComponent(ticketId)}&photo=${encodeURIComponent(photoId)}`,
    { method: 'DELETE' }, (now) => now.filter(p => p.id !== photoId));

  const getTicket = (ticketId) => tickets.find(t => t.id === ticketId);

  const getTicketsByFSE = (fseUid) => tickets.filter(t => t.assignedFSE === fseUid);

  return (
    <TicketContext.Provider value={{ tickets, loadingJobs, addTicket, updateTicket, getTicket, getTicketsByFSE, addPartsRequest, addBudgetRequest, addReportPhoto, removeReportPhoto, refreshJobs: PORTAL_URL ? loadJobs : null, portalNotice, offlineSince, team, createTicket, assignTicket, lookupCase, searchCases, closeNetsuiteCase, addCaseReport, saveJob, deleteJob, caseMessages }}>
      {children}
    </TicketContext.Provider>
  );
};

export const useTickets = () => useContext(TicketContext);
