// Self-check: the client's contact and concern read from a NetSuite case's intake message, and the full date.
// Made-up messages only. Run: node scripts/check-intake.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// The app imports './portal' without ".js", as Metro allows; Node needs the extension.
registerHooks({ resolve: (spec, ctx, next) => next(/^\.{1,2}\/(?:[^/]*\/)*[^./]+$/.test(spec) ? `${spec}.js` : spec, ctx) });
const { intakeOf } = await import('../src/utils/portal.js');
const { fullDateOf, dayOf } = await import('../src/utils/ticketUtils.js');

// Newest first, as the portal sends them: an FSE's report, then the Viber/hotline intake (with direction marks).
const intake = {
  id: 'm1', incoming: true,
  text: 'AE: Test Agent\nDate: Jan 5, 2026\nCompany: Sample Trading\n‎Location: Sample City\nContact Person: Juan Test\nContact number: 0900 000 0000\nMachine: Sample X100\nConcern: Paper jam on tray 2,\nstill jams after cleaning\n\nThanks',
};
const report = { id: 'm2', incoming: true, text: 'Fse: Test Tech\nDate: Jan 6, 2026\nMachine: Sample X100\nStatus: Done\nRemarks: OK' };
assert.deepEqual(intakeOf([report, intake]), {
  contactPerson: 'Juan Test', clientContact: '0900 000 0000', clientConcern: 'Paper jam on tray 2, still jams after cleaning',
});
// Other ways the number is labelled.
assert.equal(intakeOf([{ id: 'a', text: 'Location: X\nContact No.: 0911' }]).clientContact, '0911');
assert.equal(intakeOf([{ id: 'a', text: 'Location: X\nContact #: 0922' }]).clientContact, '0922');

// No template: the client's first message is the concern (spaces folded, long text cut).
const free = { id: 'f1', incoming: true, text: 'Hi, our printer\n  shows error E-02.' };
const reply = { id: 'f2', incoming: false, text: 'Noted, we will send an FSE.' };
assert.deepEqual(intakeOf([reply, free]), { contactPerson: '', clientContact: '', clientConcern: 'Hi, our printer shows error E-02.' });
const long = intakeOf([{ id: 'l', incoming: true, text: 'x'.repeat(500) }]).clientConcern;
assert.equal(long.length, 300);
assert.ok(long.endsWith('…'));
// ...unless that first message is a filled-in form, such as an FSE's report; nothing incoming, nothing at all.
assert.equal(intakeOf([report]).clientConcern, '');
assert.equal(intakeOf([reply]).clientConcern, '');
assert.equal(intakeOf([]).clientConcern, '');

// The date in full; a multi-day Installation in one; demo dates as written. dayOf keeps its short form.
assert.equal(fullDateOf({ scheduledDate: '2026-11-28' }), 'Nov 28, 2026');
assert.equal(fullDateOf({ scheduledDate: '2026-11-25 to 2026-11-28' }), 'Nov 25–28, 2026');
assert.equal(fullDateOf({ scheduledDate: '2026-11-30 to 2026-12-02' }), 'Nov 30–Dec 2, 2026');
assert.equal(fullDateOf({ scheduledDate: 'September 16, 2026' }), 'September 16, 2026');
assert.equal(fullDateOf({ scheduledDate: null }), '');
assert.equal(dayOf({ scheduledDate: '2026-11-25 to 2026-11-28' }), 'Nov 25–28');
assert.equal(dayOf({ scheduledDate: '2026-11-28' }), 'Nov 28');
assert.equal(dayOf({ scheduledDate: 'September 16, 2026' }), 'Sep 16');
console.log('intake checks pass');
