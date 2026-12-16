import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { IS_WEB, PORTAL_URL } from '../utils/portal';

// Web build served by the portal (/fse): the app's screens have no portal header, so this is the way back to the
// portal's dashboard. Not shown on phones or in demo mode.
export default function PortalHomeLink() {
  const { colors } = useTheme();
  if (!IS_WEB || !PORTAL_URL) return null;
  return (
    <TouchableOpacity
      accessibilityRole="link"
      accessibilityLabel="Back to the portal dashboard"
      onPress={() => window.location.assign('/dashboard')}
      style={[styles.link, { borderColor: colors.border }]}
      activeOpacity={0.8}
    >
      <Ionicons name="grid-outline" size={14} color={colors.textMuted} />
      <Text style={[styles.text, { color: colors.textMuted }]}>Portal</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  text: { fontSize: 12, fontWeight: '600' },
});
