// Self-check: what a person does is written on the phone before it is sent, is sent once and in order, and never goes back
// (src/utils/saves.js). A fake storage and a fake portal. Run: node scripts/check-saves.mjs
import assert from 'node:assert/strict';
const { newId, isRefusal, withUpdate, netsuiteToSend, withSteps, openSaves, sendRound, jobsKeyOf, msgsKeyOf } = await import('../src/utils/saves.js');
const { keptOf, withKept, afterAnswer, afterLoad } = await import('../src/utils/reports.js');

const STEPS = '@techsupport_pending_saves:me', REPORTS = '@techsupport_reports:me';
// AsyncStorage: slow enough that two calls can cross; `room` = how many characters fit.
const storageOf = (data = {}, room = Infinity) => {
  const wait = () => new Promise(r => setTimeout(r, 1));
  const put = (k, v) => {
    if (Object.entries({ ...data, [k]: v }).reduce((n, [, x]) => n + x.length, 0) > storage.room) throw new Error('full');
    data[k] = v;
  };
  const storage = {
    data, room, broken: false,
    getItem: async (k) => { await wait(); return data[k] ?? null; },
    setItem: async (k, v) => { await wait(); put(k, v); },
    removeItem: async (k) => { await wait(); delete data[k]; },
    multiGet: async (ks) => { await wait(); if (storage.broken) throw new Error('read failed'); return ks.map(k => [k, data[k] ?? null]); },
    multiSet: async (pairs) => { await wait(); pairs.forEach(([k, v]) => put(k, v)); },
    multiRemove: async (ks) => { await wait(); ks.forEach(k => delete data[k]); },
    getAllKeys: async () => { await wait(); return Object.keys(data); },
  };
  return storage;
};
const stored = (storage, key) => JSON.parse(storage.data[key] || '{}');
const step = (id, status, details = {}, at = 1) => s => withUpdate(s, id, status && { status }, details, `Ticket ${id}`, at);

// A new ticket's id is a UUID, each time another one.
assert.match(newId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
assert.equal(new Set(Array.from({ length: 1000 }, newId)).size, 1000);

// Only the portal's own words are a refusal; a host's page, no signal and an ended session are not.
const refusal = (status, error = 'No.') => Object.assign(new Error(error), { status, data: { error } });
const hostPage = (status) => Object.assign(new Error('not answering'), { status, data: {} });
const noSignal = () => Object.assign(new Error('No internet'), { offline: true });
assert.deepEqual([refusal(400), refusal(409), hostPage(403), hostPage(404), refusal(500), noSignal(), Object.assign(refusal(401), { sessionEnded: true })].map(isRefusal),
  [true, true, false, false, false, false, false]);

// Seen at once, written before the promise is done, and two quick changes both stay.
{
  const storage = storageOf(), saves = openSaves(storage);
  const first = saves.change('me', step('7', 'toclient', { ongoingAt: 'a' }));
  assert.equal(saves.now('me').steps[7].status, 'toclient');
  assert.equal(storage.data[STEPS], undefined);
  const second = saves.change('me', step('7', 'ongoing', { arrivalAt: 'b' }, 2));
  assert.deepEqual([await first, await second], [true, true]);
  assert.deepEqual(stored(storage, STEPS), { 7: { status: 'ongoing', id: '7', label: 'Ticket 7', at: 2 } }); // the newer one took its place
  assert.deepEqual(stored(storage, REPORTS)[7].unsent, ['ongoingAt', 'arrivalAt']);
  assert.deepEqual(saves.now('other'), { steps: {}, reports: {} });
  // A second open copy of the app on the same storage: neither loses what the other wrote.
  const tab = openSaves(storage);
  await tab.change('me', step('8', 'pending'));
  await saves.change('me', step('9', 'success'));
  assert.deepEqual(Object.keys(saves.now('me').steps), ['7', '8', '9']);
}

// No room: the copies of what the portal has too go first, the messages before the list. Still none: kept in memory and written later.
{
  const storage = storageOf({ [jobsKeyOf('me')]: 'x'.repeat(300), [msgsKeyOf('me')]: 'x'.repeat(300), other: 'x'.repeat(100) }, 750);
  const saves = openSaves(storage);
  assert.equal(await saves.change('me', step('7', 'toclient')), true);
  assert.deepEqual([jobsKeyOf('me') in storage.data, msgsKeyOf('me') in storage.data], [true, false]);
  storage.room = 100;
  assert.equal(await saves.change('me', step('7', 'success', { serviceFindings: 'Roller' })), false);
  assert.equal(saves.now('me').steps[7].status, 'success');
  assert.equal(saves.now('me').reports[7].serviceFindings, 'Roller');
  storage.room = 750;
  assert.equal(await saves.load('me'), true);
  assert.equal(stored(storage, STEPS)[7].status, 'success');
}
// What cannot be read is never written over; text that is no JSON is.
{
  const storage = storageOf({ [STEPS]: '{"5":{"id":"5","status":"success"}}', [REPORTS]: '{broken' }), saves = openSaves(storage);
  storage.broken = true;
  assert.equal(await saves.change('me', step('7', 'toclient', { a: 1 })), false);
  assert.equal(storage.data[STEPS], '{"5":{"id":"5","status":"success"}}');
  storage.broken = false;
  assert.equal(await saves.load('me'), true);
  assert.deepEqual([Object.keys(stored(storage, STEPS)), Object.keys(stored(storage, REPORTS))], [['5', '7'], ['7']]);
}

// The list: each step on its own job, as the portal saves it.
const list = [{ id: '7', status: 'success', status_note: 'n', client_signed_at: 't' }, { id: '8', status: 'pending', pending_reason: 'parts', next_visit_date: 'd' }];
assert.equal(withSteps(list, {})[0], list[0]);
assert.deepEqual(withSteps(list, { 7: { status: 'toclient' }, 8: { status: 'ongoing' } }), [
  { id: '7', status: 'toclient', status_note: 'n', client_signed_at: null, pending_reason: null, next_visit_date: null },
  { id: '8', status: 'ongoing', status_note: undefined, client_signed_at: null, pending_reason: null, next_visit_date: null },
]);
assert.equal(withSteps(list, { 7: { status: 'success' } })[0].client_signed_at, 't');
assert.deepEqual(['status_note', 'pending_reason', 'next_visit_date'].map(k => withSteps(list, { 8: { status: 'pending', status_note: 'x', pending_reason: 'others' } })[1][k]), ['x', 'others', 'd']);

// ── Sending ──
// `portal(body, n)` answers the n-th call; during a call the test can do something else first.
const round = async (saves, portal, here = () => true) => {
  const calls = [], answers = [];
  const later = await sendRound(saves, 'me', {
    send: async (body) => { calls.push(body); return portal(body, calls.length); },
    here, ticketOf: () => ({}),
    onAnswer: (sent, answer, error) => answers.push([sent.id, error?.message || 'ok']),
  });
  return { calls, answers, later };
};
const fresh = async (...changes) => {
  const storage = storageOf({ [jobsKeyOf('me')]: JSON.stringify({ at: 'x', jobs: [{ id: '7', status: 'scheduled' }, { id: '8', status: 'scheduled' }] }) });
  const saves = openSaves(storage);
  for (const c of changes) await saves.change('me', c);
  return { storage, saves };
};
const what = (body) => `${body.id}:${body.status || Object.keys(body.report)}`;
const keptStatus = (storage, id) => stored(storage, jobsKeyOf('me')).jobs.find(j => j.id === id).status;

// A Done: the step first, then its report; nothing waits after it, and the kept list has the step.
{
  const { storage, saves } = await fresh(step('7', null, { arrivalNote: 'x' }), step('8', 'toclient'), step('7', 'success', { closedBy: 'Ana' }));
  const r = await round(saves, () => ({ ok: true }));
  assert.deepEqual(r.calls.map(what), ['7:success', '8:toclient', '7:arrivalNote,closedBy']);
  assert.deepEqual(Object.keys(r.calls[0]), ['status', 'id']); // no label and no time in what the portal gets
  assert.equal(r.later, null);
  assert.deepEqual(stored(storage, STEPS), {});
  assert.deepEqual([keptStatus(storage, '7'), keptStatus(storage, '8')], ['success', 'toclient']);
  assert.deepEqual((await round(saves, () => ({ ok: true }))).calls, []);
}
// A newer step made while the older one is on its way: only the older one goes from the list, and the newer one is sent after it.
{
  const { storage, saves } = await fresh(step('7', 'toclient'));
  const r = await round(saves, async (body, n) => { if (n === 1) await saves.change('me', step('7', 'ongoing', {}, 2)); return { ok: true }; });
  assert.deepEqual(r.calls.map(what), ['7:toclient', '7:ongoing']);
  assert.deepEqual([stored(storage, STEPS), keptStatus(storage, '7')], [{}, 'ongoing']);
  // The same step made again while the first is on its way is its own step.
  await saves.change('me', step('7', 'pending', {}, 3));
  const again = await round(saves, async (body, n) => { if (n === 1) await saves.change('me', step('7', 'pending', {}, 4)); return { ok: true }; });
  assert.equal(again.calls.length, 2);
}
// Another open copy of the app puts a newer step in its place: the older one is not sent any more.
{
  const { storage, saves } = await fresh(step('7', 'toclient'), step('8', 'toclient'));
  const tab = openSaves(storage);
  const r = await round(saves, async (body, n) => { if (n === 1) await tab.change('me', step('8', 'success', {}, 2)); return { ok: true }; });
  assert.deepEqual(r.calls.map(what), ['7:toclient', '8:success']);
}
// No signal: the round stops and everything waits. A host's error page or a 5xx: that ticket waits (its report too), the others go on.
{
  const { storage, saves } = await fresh(step('7', 'success', { closedBy: 'Ana' }), step('8', 'toclient'));
  let r = await round(saves, () => { throw noSignal(); });
  assert.deepEqual([r.calls.length, r.later.offline, Object.keys(stored(storage, STEPS))], [1, true, ['7', '8']]);
  assert.equal(keptStatus(storage, '7'), 'scheduled');
  for (const e of [hostPage(404), refusal(500)]) {
    await saves.change('me', step('8', 'toclient'));
    r = await round(saves, (body) => { if (body.id === '7') throw e; return { ok: true }; });
    assert.deepEqual([r.calls.map(what), r.later, Object.keys(stored(storage, STEPS))], [['7:success', '8:toclient'], e, ['7']]);
  }
  // No access to the Scheduler (any more) says nothing about the step: it waits.
  r = await round(saves, () => { throw Object.assign(refusal(403), { data: { error: 'No.', noAccess: true } }); });
  assert.deepEqual([r.calls.length, Object.keys(stored(storage, STEPS))], [1, ['7']]);
}
// The portal says no: told and dropped, the list keeps its status, and what was filled in still goes.
{
  const { storage, saves } = await fresh(step('7', 'success', { closedBy: 'Ana', serviceFindings: 'mine', history: [1], netsuiteReport: { text: 't' } }));
  const r = await round(saves, (body) => {
    if (body.status) throw refusal(409, 'Already done by Ben.');
    return { ok: true, kept: { closedBy: 'Ben', serviceFindings: 'his' }, keptWhy: 'done', doneBy: 'Ben' };
  });
  assert.deepEqual(r.answers, [['7', 'Already done by Ben.'], ['7', 'ok']]);
  assert.deepEqual([stored(storage, STEPS), keptStatus(storage, '7')], [{}, 'scheduled']);
  const left = stored(storage, REPORTS)[7];
  assert.deepEqual([left.closedBy, left.serviceFindings, left.unsent, 'netsuiteReport' in left], ['Ben', 'his', [], false]);
}
// Not on the ticket any more: the report waits until the ticket is back in the list. Another refusal is not sent again.
{
  const { storage, saves } = await fresh(step('7', null, { arrivalNote: 'x' }), step('8', null, { arrivalNote: 'y' }));
  const no = (body) => { throw refusal(body.id === '7' ? 404 : 400); };
  await round(saves, no);
  assert.deepEqual([stored(storage, REPORTS)[7].notOn, stored(storage, REPORTS)[7].unsent, stored(storage, REPORTS)[8].refused], [true, ['arrivalNote'], ['arrivalNote']]);
  assert.equal((await round(saves, no)).calls.length, 0);
  await saves.change('me', s => ({ ...s, reports: afterLoad(s.reports, [{ id: '7', job: {} }], s.reports) }));
  assert.deepEqual((await round(saves, () => ({ ok: true }))).calls.map(what), ['7:arrivalNote']);
  assert.equal('notOn' in stored(storage, REPORTS)[7], false);
}
// Signed out while a step is on its way: what the portal took leaves the list, the rest waits, the screen is left alone.
{
  const { storage, saves } = await fresh(step('7', 'toclient'), step('8', 'toclient'));
  let here = true;
  const r = await round(saves, () => { here = false; return { ok: true }; }, () => here);
  assert.deepEqual([r.calls.length, r.answers, Object.keys(stored(storage, STEPS))], [1, [], ['8']]);
  // A refusal that nobody would be told waits for them too.
  here = true;
  await round(saves, () => { here = false; throw refusal(409); }, () => here);
  assert.deepEqual(Object.keys(stored(storage, STEPS)), ['8']);
}
// Full storage: sent from memory all the same, and not sent again.
{
  const storage = storageOf({}, 5), saves = openSaves(storage);
  assert.equal(await saves.change('me', step('7', 'toclient')), false);
  assert.equal((await round(saves, () => ({ ok: true }))).calls.length, 1);
  assert.equal((await round(saves, () => ({ ok: true }))).calls.length, 0);
}
// What an app from before 2027-01-01 left behind is sent too.
{
  const storage = storageOf({ [STEPS]: '{"7":{"id":"7","status":"pending","status_note":"n","pending_reason":"others","label":"L"}}' }), saves = openSaves(storage);
  assert.deepEqual((await round(saves, () => ({ ok: true }))).calls, [{ id: '7', status: 'pending', status_note: 'n', pending_reason: 'others' }]);
  assert.deepEqual(stored(storage, STEPS), {});
}

// The NetSuite report of a Done goes once its ticket has nothing waiting.
{
  const waits = (...changes) => netsuiteToSend(changes.reduce((s, c) => c(s), { steps: {}, reports: {} })).map(([id]) => id);
  const sentAll = s => ({ ...s, reports: Object.fromEntries(Object.entries(s.reports).map(([k, r]) => [k, { ...r, unsent: [] }])) });
  const ns = { netsuiteReport: { text: 't' } };
  assert.deepEqual(waits(step('7', 'success', ns)), []);
  assert.deepEqual(waits(step('7', null, ns)), []);
  assert.deepEqual(waits(step('7', null, ns), sentAll), ['7']);
  assert.deepEqual(waits(step('7', null, { netsuiteReport: { text: 't', sentAt: 1 } }), sentAll), []);
  assert.deepEqual(waits(step('7', null, { netsuiteReport: { text: 't', error: 'x' } }), sentAll), []);
}

// ── What the portal saved instead (`kept`) ──
const sent = { arrivalLocation: '14.1, 121.2', backupParts: [{ code: 'F', usedOnSite: true }] };
const kept = { arrivalLocation: 'Sample St (14.1, 121.2)', backupParts: [{ code: 'F' }] };
assert.deepEqual(withKept({ ...sent, x: 1 }, sent, kept), { ...kept, x: 1 });
assert.deepEqual(withKept({ ...sent, arrivalLocation: 'changed' }, sent, kept), { arrivalLocation: 'changed', backupParts: kept.backupParts });
const same = { ...sent };
assert.equal(withKept(same, sent, keptOf({ ok: true })), same); // an older portal sends none
// Prices it did not take, unless they were checked again meanwhile.
const old = { pricing: { at: '1' }, esignToken: 'T' }, mine = { pricing: { at: '2' }, esignToken: null };
assert.deepEqual(withKept(mine, mine, keptOf({ priceRefused: 'newer', ...old })), old);
assert.equal(withKept({ ...mine, pricing: { at: '3' } }, mine, keptOf({ priceRefused: 'newer', ...old })).pricing.at, '3');
// The NetSuite report that waits: dropped when somebody else finished the ticket, never one that was sent; rewritten when its prices changed.
const r = { closedBy: 'Ana', netsuiteReport: { caseNo: '1', text: 'mine' }, unsent: ['closedBy'] };
assert.equal('netsuiteReport' in afterAnswer(r, { closedBy: 'Ana' }, { keptWhy: 'done', kept: { closedBy: 'Ben' } }, {}), false);
assert.equal(afterAnswer({ ...r, netsuiteReport: { sentAt: 1 } }, {}, { keptWhy: 'done' }, {}).netsuiteReport.sentAt, 1);
assert.equal(afterAnswer(r, {}, { keptWhy: 'signed' }, {}).netsuiteReport.text, 'mine');
assert.match(afterAnswer(r, {}, { priceRefused: 'newer', pricing: null }, { serviceFindings: 'Roller' }).netsuiteReport.text, /Action done: Roller/);

// ── The copies for use without signal ──
{
  const storage = storageOf({ [jobsKeyOf('a')]: '{}', [msgsKeyOf('a')]: '{}', [jobsKeyOf('me')]: '{}', [STEPS]: '{}', '@techsupport_pending_saves:a': '{}' });
  const saves = openSaves(storage);
  saves.changeCopy(jobsKeyOf('a'), () => ({ at: 'late' })); // on its way when the person signs out
  await saves.forgetCopies('me');
  assert.deepEqual(Object.keys(storage.data).sort(), [jobsKeyOf('me'), '@techsupport_pending_saves:a', STEPS].sort());
  await saves.forgetCopies();
  assert.deepEqual(Object.keys(storage.data).sort(), ['@techsupport_pending_saves:a', STEPS].sort());
  // A broken copy is replaced, and a change that returns nothing leaves it.
  storage.data[jobsKeyOf('me')] = '{broken';
  assert.equal(await saves.copy(jobsKeyOf('me')), null);
  await saves.changeCopy(jobsKeyOf('me'), () => ({ at: 'now', jobs: [] }));
  await saves.changeCopy(jobsKeyOf('me'), () => undefined);
  assert.equal((await saves.copy(jobsKeyOf('me'))).at, 'now');
  // A copy too long to read back (Android, over 2 MB) does not stay for good: the next list takes its place.
  const read = storage.getItem;
  storage.getItem = async () => { throw new Error('Row too big'); };
  assert.equal(await saves.copy(jobsKeyOf('me')), null);
  await saves.changeCopy(jobsKeyOf('me'), () => ({ at: 'shorter', jobs: [] }));
  storage.getItem = read;
  assert.equal((await saves.copy(jobsKeyOf('me'))).at, 'shorter');
}
console.log('saves ok');
