// Self-check: the GPS place for Ongoing, Arrival and Done never waits forever without signal (src/utils/location.js).
// A fake expo-location with short waits. Run: node scripts/check-location.mjs
import assert from 'node:assert/strict';
const { captureLocation } = await import('../src/utils/location.js');

const waits = { gps: 50, address: 30 };
const never = () => new Promise(() => {});
const fix = { coords: { latitude: 14.554321, longitude: 121.024409 } };
const fake = (over = {}) => ({
  Accuracy: { High: 4 },
  requestForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  getCurrentPositionAsync: async () => fix,
  getLastKnownPositionAsync: async () => null,
  reverseGeocodeAsync: async () => [{ name: '12 Sample St', city: 'Sample City', region: 'Metro' }],
  ...over,
});
const timed = async (Location, isWeb = false) => {
  const t0 = Date.now();
  const place = await captureLocation(Location, isWeb, waits);
  return { place, ms: Date.now() - t0 };
};

// With signal: the street address, and the coordinates beside it.
const both = '12 Sample St, Sample City, Metro (14.55432, 121.02441)';
assert.equal((await timed(fake())).place, both);
// No fix in time: the last known place.
let r = await timed(fake({ getCurrentPositionAsync: never, getLastKnownPositionAsync: async () => fix }));
assert.equal(r.place, both);
assert.ok(r.ms < 200, `waited ${r.ms} ms`);
// No fix and no last known place: says so instead of waiting.
r = await timed(fake({ getCurrentPositionAsync: never }));
assert.equal(r.place, 'Location not available');
assert.ok(r.ms < 200, `waited ${r.ms} ms`);
// Address lookup hangs without internet: the coordinates.
r = await timed(fake({ reverseGeocodeAsync: never }));
assert.equal(r.place, '14.55432, 121.02441');
assert.ok(r.ms < 200, `waited ${r.ms} ms`);
// Both hang: last known place's coordinates within the two waits.
r = await timed(fake({ getCurrentPositionAsync: never, getLastKnownPositionAsync: async () => fix, reverseGeocodeAsync: never }));
assert.equal(r.place, '14.55432, 121.02441');
assert.ok(r.ms < 250, `waited ${r.ms} ms`);
// Address lookup fails at once (offline geocoder): the coordinates.
assert.equal((await timed(fake({ reverseGeocodeAsync: async () => { throw new Error('Service not available'); } }))).place, '14.55432, 121.02441');
// An address with nothing readable in it: the coordinates.
assert.equal((await timed(fake({ reverseGeocodeAsync: async () => [{}] }))).place, '14.55432, 121.02441');
// No permission.
assert.equal((await timed(fake({ requestForegroundPermissionsAsync: async () => ({ status: 'denied' }) }))).place, 'Location not available');
// In a browser: no question of our own first (it could wait forever, or be answered "denied" wrongly); the browser's own
// question while the place is read gets its time; and it still ends when nothing comes.
const asked = [];
const web = (over) => timed(fake({ requestForegroundPermissionsAsync: () => { asked.push(1); return never(); }, reverseGeocodeAsync: async () => { throw new Error('none on web'); }, ...over }), true);
assert.equal((await web()).place, '14.55432, 121.02441');
assert.equal((await web({ getCurrentPositionAsync: () => new Promise(r => setTimeout(r, 2 * waits.gps, fix)) })).place, '14.55432, 121.02441');
assert.equal((await web({ getCurrentPositionAsync: async () => { throw new Error('User denied Geolocation'); } })).place, 'Location not available');
r = await web({ getCurrentPositionAsync: never });
assert.equal(r.place, 'Location not available');
assert.ok(r.ms < 400, `waited ${r.ms} ms`);
assert.equal(asked.length, 0);
// The real waits: 15 s for a fix, 5 s for the address.
const { WAITS } = await import('../src/utils/location.js');
assert.deepEqual(WAITS, { gps: 15000, address: 5000 });
console.log('check-location: ok');
