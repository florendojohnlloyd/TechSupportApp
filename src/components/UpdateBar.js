import React, { useSyncExternalStore } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import { onPwaChange, updateReady } from '../utils/pwa';

// Followed from app start, not with useUpdates(): that hook starts from the state at app start (this
// app is built without live bindings, see metro.config.js), so it missed a download that finished
// before the bar was first drawn, which is the usual case (seen on the emulator 2026-12-11).
let pending = !!Updates.latestContext?.isUpdatePending;
const notifyAll = new Set();
Updates.addUpdatesStateChangeListener(({ context }) => {
  pending = !!context?.isUpdatePending;
  notifyAll.forEach(notify => notify());
});
const subscribe = (notify) => { notifyAll.add(notify); return () => notifyAll.delete(notify); };
// The installed web app gets its versions from the portal (its service worker, src/utils/pwa.js): a reload shows the new one.
const [follow, isReady, restart] = Platform.OS === 'web'
  ? [onPwaChange, updateReady, () => window.location.reload()]
  : [subscribe, () => pending, () => Updates.reloadAsync().catch(() => {})];

/**
 * A newer version of the app was downloaded (the app fetches it in the background when opened): a tap
 * restarts into it, instead of waiting for the next opening. Same look as the "View as" bar.
 */
export default function UpdateBar() {
  const isUpdatePending = useSyncExternalStore(follow, isReady);
  if (!isUpdatePending) return null;
  return (
    <View style={styles.wrap}>
      <TouchableOpacity
        style={styles.bar}
        onPress={restart}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="New update ready. Restart the app to use it."
      >
        <Ionicons name="cloud-download-outline" size={16} color="#fff" />
        <Text style={styles.text} numberOfLines={1}>New update ready</Text>
        <View style={styles.btn}><Text style={styles.btnText}>Restart</Text></View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 8, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#111827', borderRadius: 999, paddingLeft: 14, paddingRight: 6, paddingVertical: 6, maxWidth: '100%', elevation: 6 },
  text: { color: '#fff', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  btn: { backgroundColor: '#16A34A', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  btnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
});
