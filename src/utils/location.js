// The place saved with Ongoing, Arrival and Done. Without signal a phone may take very long to get a fix (or never
// does) and the street-address lookup needs internet, so both have a time limit (since 2026-12-17): then the
// phone's last known place, then "Location not available"; an address that does not come back leaves the coordinates.
export const WAITS = { gps: 15000, address: 5000 };
const LAST_KNOWN_MAX_AGE_MS = 10 * 60 * 1000;

export const within = (promise, ms) => {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

/** Location = expo-location, passed in so scripts/check-location.mjs can run this without a phone. */
export async function captureLocation(Location, isWeb, waits = WAITS) {
  try {
    // A browser asks by itself when the place is read: its own limit starts after the answer, so ours is longer there. Asked
    // before that, it has no limit at all, and an iPhone can say "denied" of a permission it has (2027-01-02).
    if (!isWeb && (await Location.requestForegroundPermissionsAsync()).status !== 'granted') return 'Location not available';
    const loc = await within(Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High, // GPS itself: works without internet, unlike the Wi-Fi/cell "Balanced" fix
      // Web: expo-location lets the browser reuse its last fix (maximumAge Infinity), so Arrival and Done would get Ongoing's place
      ...(isWeb && { maximumAge: 0, timeout: waits.gps }),
    }), isWeb ? 4 * waits.gps : waits.gps).catch(() => Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS }));
    if (!loc) return 'Location not available';
    // No address (always on web: reverseGeocodeAsync returns [] there; or the geocoder failed or was too slow): the coordinates
    // alone; the portal adds the address. With one, both are saved (2027-01-01): the address can be the next building's.
    const coords = `${loc.coords.latitude.toFixed(5)}, ${loc.coords.longitude.toFixed(5)}`;
    const [address] = await within(Location.reverseGeocodeAsync({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
    }), waits.address).catch(() => []);
    if (!address) return coords;
    // Build readable location — try multiple field combinations
    const parts = [address.name, address.street, address.district, address.city || address.subregion, address.region].filter(Boolean);
    // Deduplicate consecutive identical parts
    const unique = parts.filter((p, i) => p !== parts[i - 1]);
    const text = unique.slice(0, 4).join(', ') || address.formattedAddress;
    return text ? `${text} (${coords})` : coords;
  } catch {
    return 'Could not get location';
  }
}
