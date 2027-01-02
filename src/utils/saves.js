// What a person did waits on the phone until the portal has it: the steps (one per ticket, the newest) and the report
// (reports.js). Each is written here before it is sent (2027-01-01), so nothing is lost when the app closes, the answer does
// not come back, the person signs out or two taps follow each other. Also the copies an own device keeps to work without
// signal: the last list and the case messages. (No react-native import: scripts/check-saves.mjs runs this file.)
import { afterAnswer, afterSend, changedReport, reportsKeyOf, unsentOf } from './reports.js';

const stepsKeyOf = (uid) => `@techsupport_pending_saves:${uid}`;
export const jobsKeyOf = (uid) => `@techsupport_jobs:${uid}`;
export const msgsKeyOf = (uid) => `@techsupport_case_msgs:${uid}`;

/** An id for a new ticket (a UUID; phones have no crypto.randomUUID). */
export const newId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const n = Math.floor(Math.random() * 16);
  return (c === 'x' ? n : (n % 4) + 8).toString(16);
});

/** The portal itself said no, in its own words. Anything else is tried again: no signal, a 5xx, or its host's error page. */
export const isRefusal = (e) => e.status >= 400 && e.status < 500 && !e.sessionEnded && !!e.data?.error;

// ── What waits: { steps: { [ticket id]: step }, reports: { [ticket id]: kept copy } } ──

/** A step and what was filled in with it. A newer step takes the place of the ticket's waiting one. `label` names the
 *  ticket in a message: it can be off the list by then. */
export const withUpdate = (s, id, step, details, label, now) => ({
  steps: step ? { ...s.steps, [id]: { ...step, id, label, at: now } } : s.steps,
  reports: Object.keys(details).length ? { ...s.reports, [id]: { ...changedReport(s.reports[id], details, now), label } } : s.reports,
});

/** Once the portal took or refused a step: that very step goes, not a newer one made meanwhile. */
const withoutStep = (s, step) => {
  if (JSON.stringify(s.steps[step.id]) !== JSON.stringify(step)) return s;
  const { [step.id]: gone, ...steps } = s.steps;
  return { ...s, steps };
};

/** What to send next: the steps, then the report of each ticket with no step waiting (the portal must know who finished it
 *  first). `tried`: the tickets that did not go through in this round. */
const nextToSend = ({ steps, reports }, tried) => {
  const step = Object.values(steps).find(x => !tried.has(x.id));
  if (step) return { id: step.id, step };
  const id = Object.keys(reports).find(k => !steps[k] && !tried.has(k) && reports[k].notOn !== true && unsentOf(reports[k]));
  return id && { id, report: unsentOf(reports[id]), was: reports[id] };
};

/** The reports of a Done that still have to go to their NetSuite case: once the ticket's step and report are on the portal. */
export const netsuiteToSend = ({ steps, reports }) => Object.entries(reports)
  .filter(([id, r]) => r.netsuiteReport && !r.netsuiteReport.sentAt && !r.netsuiteReport.error && !steps[id] && !unsentOf(r))
  .map(([id, r]) => [id, r.netsuiteReport]);

const DONE = ['success', 'l1done', 'l2done'];
/** The jobs of a list with the steps on top, each as the portal saves it. A step that is no Done belongs to an open visit:
 *  the client's signature of a finished one does not count for it. */
export const withSteps = (jobs, steps) => jobs.map((j) => {
  const step = steps[j.id];
  if (!step) return j;
  const pending = step.status === 'pending';
  return {
    ...j,
    status: step.status,
    status_note: step.status_note || j.status_note,
    pending_reason: pending ? step.pending_reason || j.pending_reason : null,
    next_visit_date: pending ? j.next_visit_date : null,
    client_signed_at: DONE.includes(step.status) ? j.client_signed_at : null,
  };
});

/**
 * The device's storage. `now(uid)` is what waits for the portal, each change at once; `change` writes it, one at a time, as
 * read, change, write: a second open copy of the app (a browser tab beside the installed app) loses nothing. What could not
 * be written (storage full) stays in memory and goes with the next write.
 */
export const openSaves = (storage) => {
  const people = {};
  const of = (uid) => (people[uid] = people[uid] || { stored: { steps: {}, reports: {} }, changes: [] });
  const apply = (s, change) => { try { return change(s); } catch { return s; } }; // one bad change does not hold up the others
  const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
  let queue = Promise.resolve();
  const inTurn = (work) => { const done = queue.then(work); queue = done.catch(() => {}); return done; };

  // Full: the copies of what the portal has too make room, the messages first.
  const write = async (pairs, copies) => {
    try { await storage.multiSet(pairs); } catch (e) {
      if (!copies.length) throw e;
      await storage.removeItem(copies[0]);
      await write(pairs, copies.slice(1));
    }
  };
  const load = (uid) => inTurn(async () => {
    const person = of(uid), { changes } = person;
    const keys = [stepsKeyOf(uid), reportsKeyOf(uid)];
    const [steps, reports] = (await storage.multiGet(keys)).map(([, text]) => parse(text) || {});
    const s = changes.reduce(apply, { steps, reports });
    if (changes.length) await write([[keys[0], JSON.stringify(s.steps)], [keys[1], JSON.stringify(s.reports)]], [msgsKeyOf(uid), jobsKeyOf(uid)]);
    person.stored = s;
    person.changes = person.changes.slice(changes.length); // those made meanwhile have their own turn
    return true;
  }).catch(() => false);

  return {
    now: (uid) => of(uid).changes.reduce(apply, of(uid).stored),
    /** `change(s)` returns the new { steps, reports }; it runs again on what the storage has. True once written. */
    change: (uid, change) => { const person = of(uid); person.changes = [...person.changes, change]; return load(uid); },
    /** Reads it again, and writes what could not be written before. */
    load,
    /** A kept copy (jobsKeyOf, msgsKeyOf), or null. */
    copy: (key) => inTurn(async () => parse(await storage.getItem(key))).catch(() => null),
    /** `change(copy or null)` returns the new copy, or nothing to leave it. A failure only means an older copy without signal.
     *  One that cannot be read (too long for Android) counts as none, so the next list takes its place. */
    changeCopy: (key, change) => inTurn(async () => {
      const next = change(parse(await storage.getItem(key).catch(() => null)));
      if (next) await storage.setItem(key, JSON.stringify(next));
    }).catch(() => {}),
    /** The client details kept for other people than `uid` (nobody signed in: for everyone) leave the device. What waits for the portal stays. */
    forgetCopies: (uid) => inTurn(async () => {
      const keys = (await storage.getAllKeys()).filter(k => [jobsKeyOf, msgsKeyOf].some(keyOf => k.startsWith(keyOf('')) && k !== (uid && keyOf(uid))));
      if (keys.length) await storage.multiRemove(keys);
    }).catch(() => {}),
  };
};

/**
 * Sends what waits for `uid`, one at a time. A ticket that does not go through is left for the next round; without signal
 * or access the round stops. `send(body)`: the portal's answer, or throws. `here()`: this person is still signed in.
 * `onAnswer(sent, answer, error)`: for the screen. Returns the error that means "later", or null.
 */
export const sendRound = async (saves, uid, { send, here, ticketOf, onAnswer }) => {
  const tried = new Set();
  let later = null;
  for (;;) {
    await saves.load(uid); // another open copy of the app may have sent it, or put a newer step in its place
    const next = here() && nextToSend(saves.now(uid), tried);
    if (!next) return later;
    const { id, step, report } = next;
    let answer = null, error = null;
    try {
      const { label, at, ...body } = step || { id, report };
      answer = await send(body);
    } catch (e) {
      // Signed out meanwhile: a refusal is told when this person is back.
      if (e.offline || e.sessionEnded || e.data?.noAccess || !here()) return e;
      if (!isRefusal(e)) { later = e; tried.add(id); continue; }
      error = e;
    }
    if (step) {
      if (here()) onAnswer(next, answer, error);
      // The kept list first: closed right after, the app then shows this step and not the one before it.
      if (!error) await saves.changeCopy(jobsKeyOf(uid), (kept) => kept?.jobs && { ...kept, jobs: withSteps(kept.jobs, { [id]: step }) });
      await saves.change(uid, s => withoutStep(s, step));
      continue;
    }
    // Not on the job: kept unsent, and sent again once it is back in the list (afterLoad). Another refusal is for good.
    const notOn = !!error && [403, 404, 409].includes(error.status);
    const ticket = ticketOf(id);
    const after = (r) => (notOn ? { ...r, notOn } : error ? afterSend(r, report, true) : afterAnswer(r, report, answer, ticket));
    const written = saves.change(uid, s => (s.reports[id] ? { ...s, reports: { ...s.reports, [id]: after(s.reports[id]) } } : s));
    if (here()) onAnswer({ ...next, notOn }, answer, error);
    await written;
  }
};
