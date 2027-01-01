import React, { useState, useSyncExternalStore } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { SuccessModal } from './Animated';
import { IOS, onPwaChange, installState, askInstall, pushState, turnOnPush } from '../utils/pwa';

/** From this window width on, the web build sits in a laptop's phone frame (App.js): no strip there. */
export const FRAME_MIN = 600;

const HOW_TO_INSTALL = IOS
  ? '1. Tap Share (a square with an arrow up). If you do not see it, tap the three dots first.\n\n2. Tap Add to Home Screen, then Add. Not there? Open this page in Safari first.\n\n3. Open Tech Support from the Home Screen and sign in there.'
  : 'Open the browser\'s menu (three dots or lines) and tap Install app or Add to Home screen. If it is not there, open this page in Chrome.\n\nAlready installed? Open Tech Support from your home screen.';
const HOW_TO_ALLOW = IOS
  ? 'Open the iPhone\'s Settings, tap Notifications, then Tech Support, and allow them. Then come back to this app.'
  : 'Open the phone\'s Settings, tap Apps, then Tech Support, then Notifications, and allow them. Then come back to this app.\n\nTech Support is not in that list? Look in the browser\'s settings, under Site settings, Notifications.';
const WHY_NONE = IOS
  ? 'Notifications need iOS 16.4 or newer. Update the iPhone in Settings, General, Software Update.'
  : 'This phone\'s browser cannot show notifications. Install Tech Support from Chrome to get them.';

// What a tap does. Each gives the dialog to show after it ({ variant, title, message }), or nothing when the person
// answered the phone's own question with Not now.
async function install() {
  if (installState() === 'ask') {
    try { await askInstall(); return undefined; } catch { /* the browser took its offer back: its menu still has it */ }
  }
  return { variant: 'info', title: 'Install Tech Support', message: HOW_TO_INSTALL };
}
async function notify() {
  const before = pushState();
  if (before === 'none') return { variant: 'info', title: 'Notifications', message: WHY_NONE };
  try {
    const permission = await turnOnPush();
    if (permission === 'default') return undefined;
    if (permission === 'denied') return { variant: 'warning', title: 'Notifications are blocked', message: HOW_TO_ALLOW };
    return { variant: 'success', title: 'Notifications are on', message: 'You get one when a ticket is scheduled for you, moved or cancelled. A test is on its way. If it does not show, check the phone\'s notification settings and Do Not Disturb.' };
  } catch (e) {
    const why = e.message === 'timeout' ? 'The app is still being saved on this phone. Wait a minute with good signal and try again.'
      : e.offline || e.status ? e.message // the portal's own words
        : `Check your signal and try again. (${e.message})`;
    return { variant: 'warning', title: before === 'on' ? 'The test was not sent' : 'Notifications are not on yet', message: why };
  }
}

const PUSH = {
  on: { sub: 'On. Tap to send a test.' },
  off: { sub: 'Off. Tap to turn on.', strip: 'Notifications are off', button: 'Turn on' },
  blocked: { sub: 'Blocked. Tap to see how to allow.', strip: 'Notifications are blocked', button: 'Help' },
  none: { sub: 'Not available on this phone' },
};

/** What this phone can still do with the web app: install it, and notifications. One list for the strip below and the
 *  rows in Profile, so a closed strip can be found again. Empty in the APK, on a laptop and on someone else's screens. */
export function usePhoneChoices() {
  const { viewAs, realUser } = useAuth();
  const canInstall = useSyncExternalStore(onPwaChange, installState);
  const push = useSyncExternalStore(onPwaChange, pushState);
  if (viewAs || realUser?.impersonating) return [];
  return [
    canInstall && { key: 'install', icon: 'download-outline', title: 'Install on this phone', sub: 'Opens without signal and can notify you', strip: 'Install Tech Support', button: 'Install', act: install },
    push && { key: 'push', icon: 'notifications-outline', title: 'Notifications', ...PUSH[push], act: notify },
  ].filter(Boolean);
}

// A closed strip stays away for a week, kept in this browser.
const AWAY_MS = 7 * 24 * 60 * 60 * 1000;
const closedAt = (key) => { try { return Number(localStorage.getItem(`fse_strip_${key}`)) || 0; } catch { return 0; } };

/** Above the bottom tabs on a phone's web: install the app, then turn its notifications on. Same look as the "View as" bar. */
export default function AppBar() {
  const { width } = useWindowDimensions();
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState(null);
  const choice = usePhoneChoices().find(c => c.strip && Date.now() - closedAt(c.key) > AWAY_MS);
  const close = (key) => {
    try { localStorage.setItem(`fse_strip_${key}`, String(Date.now())); } catch { /* storage blocked or full */ }
    redraw(n => n + 1);
  };
  const press = async () => {
    setBusy(true);
    const answer = await choice.act();
    setBusy(false);
    if (answer) setSaid(answer); else close(choice.key);
  };
  return (
    <>
      {!!choice && width < FRAME_MIN && (
        <View style={styles.wrap}>
          <View style={styles.bar}>
            <Ionicons name={choice.icon} size={16} color="#fff" />
            <Text style={styles.text} numberOfLines={1}>{choice.strip}</Text>
            <TouchableOpacity onPress={press} disabled={busy} style={styles.btn} accessibilityRole="button" accessibilityLabel={`${choice.strip}. ${choice.button}`}>
              <Text style={styles.btnText}>{busy ? 'Wait…' : choice.button}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => close(choice.key)} style={styles.x} accessibilityRole="button" accessibilityLabel="Close for a week">
              <Ionicons name="close" size={18} color="#9CA3AF" />
            </TouchableOpacity>
          </View>
        </View>
      )}
      {!!said && <SuccessModal visible {...said} onClose={() => setSaid(null)} />}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 8, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#111827', borderRadius: 999, paddingLeft: 14, paddingRight: 6, paddingVertical: 6, maxWidth: '100%', elevation: 6 },
  text: { color: '#fff', fontSize: 13, fontWeight: '600', flexShrink: 1, paddingRight: 2 }, // the last letter's edge was cut off
  btn: { backgroundColor: '#2563EB', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  btnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  x: { padding: 6 },
});
