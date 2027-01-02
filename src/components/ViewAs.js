import React, { useMemo, useState } from 'react';
import { Modal, View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import { useTheme } from '../context/ThemeContext';

const STAFF_ROLE_LABELS = { coordinator: 'Service Coordinator', senior: 'Senior FSE', junior: 'Junior FSE', trainee: 'Trainee' };

/**
 * The app screens a Scheduler staff row gets, by the portal's rule (utils/mobile.ts appRoleFor):
 * Hotline Staff and Service Coordinators → Support, the field roles → FSE.
 * Managers and BSMs return null: their screens follow their portal branch scope, which the staff row doesn't carry.
 */
export const viewOf = (s) => {
  if (s.role === 'manager' || s.role === 'bsm') return null;
  if (s.hotline || s.role === 'coordinator') return { role: 'support', roleLabel: s.hotline ? 'Hotline Support' : STAFF_ROLE_LABELS.coordinator };
  return { role: 'fse', roleLabel: STAFF_ROLE_LABELS[s.role] || 'Field Service Engineer' };
};

/** Pick one of your people to see the app as they see it. */
export function ViewAsPicker({ visible, onClose, onPicked }) {
  const { colors } = useTheme();
  const { startViewAs } = useAuth();
  const { team, offlineSince } = useTickets();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');

  const people = useMemo(() => {
    const branchName = Object.fromEntries((team.branches || []).map(b => [b.id, b.name]));
    const query = q.trim().toLowerCase();
    return (team.staff || [])
      .filter(s => s.id !== team.me?.staffId)
      .map(s => ({ ...s, view: viewOf(s), branch: branchName[s.home_branch_id] || '' }))
      .filter(p => p.view && (!query || `${p.name} ${p.branch}`.toLowerCase().includes(query)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [team, q]);

  const pick = (p) => {
    startViewAs({ staffId: p.id, name: p.name, role: p.view.role, roleLabel: p.view.roleLabel });
    setQ('');
    onClose();
    onPicked?.();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: colors.bg, paddingTop: insets.top + 12 }]}>
        <View style={styles.head}>
          <Text style={[styles.title, { color: colors.text }]}>View as</Text>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={26} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          See the app the way one of your people sees it: their screens and their jobs. View only: nothing can be saved.
        </Text>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search name or branch"
          placeholderTextColor={colors.textLight}
          style={[styles.search, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        />
        <FlatList
          data={offlineSince ? [] : people}
          keyExtractor={p => p.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
          ListEmptyComponent={<Text style={[styles.hint, { color: colors.textMuted, textAlign: 'center', marginTop: 30 }]}>{offlineSince ? 'View as gets the list from the portal, which cannot be reached right now. Try again when you have signal.'
            : `No one found. ${Platform.OS === 'web' ? 'Press Refresh' : 'Pull down'} on Home to refresh the list.`}</Text>}
          renderItem={({ item: p }) => (
            <TouchableOpacity style={[styles.row, { borderBottomColor: colors.border }]} onPress={() => pick(p)} activeOpacity={0.7}>
              <Ionicons name={p.view.role === 'support' ? 'headset-outline' : 'construct-outline'} size={20} color={colors.textMuted} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.text }]}>{p.name}</Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>{[p.view.roleLabel, p.branch].filter(Boolean).join(' · ')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
            </TouchableOpacity>
          )}
        />
      </View>
    </Modal>
  );
}

/** Shown above the bottom tabs on every screen while viewing as someone, with the way back. */
export function ViewAsBar() {
  const { viewAs, stopViewAs } = useAuth();
  if (!viewAs) return null;
  return (
    <View style={styles.barWrap}>
      <View style={styles.bar}>
        <Ionicons name="eye-outline" size={16} color="#fff" />
        <Text style={styles.barText} numberOfLines={1}>Viewing as {viewAs.name} · view only</Text>
        <TouchableOpacity onPress={stopViewAs} style={styles.exit} accessibilityRole="button" accessibilityLabel="Exit view as">
          <Text style={styles.exitText}>Exit</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, paddingHorizontal: 20 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '800' },
  hint: { fontSize: 13, marginTop: 6, marginBottom: 14, lineHeight: 18 },
  search: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2 },
  barWrap: { paddingHorizontal: 16, paddingTop: 8, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#111827', borderRadius: 999, paddingLeft: 14, paddingRight: 6, paddingVertical: 6, maxWidth: '100%', elevation: 6 },
  barText: { color: '#fff', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  exit: { backgroundColor: '#EF4444', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  exitText: { color: '#fff', fontSize: 13, fontWeight: '700' },
});
