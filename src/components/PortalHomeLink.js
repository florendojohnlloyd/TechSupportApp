import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { INSTALLED, IS_WEB, PORTAL_URL } from '../utils/portal';

// Web build served by the portal (/fse), the Support Scheduler's "Mobile View": this is its "Web View" side, back to
// the Scheduler page (which has the portal header). Not shown on phones or in demo mode, nor in the
// installed web app, which would leave its own screens for it. On laptops App.js also shows the whole Web View | Mobile
// View switch beside the phone frame.
export default function PortalHomeLink() {
  const { colors } = useTheme();
  if (!IS_WEB || INSTALLED || !PORTAL_URL) return null;
  return (
    <TouchableOpacity
      accessibilityRole="link"
      accessibilityLabel="Web View: back to the Support Scheduler"
      onPress={() => window.location.assign('/scheduler')}
      style={[styles.link, { borderColor: colors.border }]}
      activeOpacity={0.8}
    >
      <Ionicons name="desktop-outline" size={14} color={colors.textMuted} />
      <Text style={[styles.text, { color: colors.textMuted }]}>Web View</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  text: { fontSize: 12, fontWeight: '600' },
});
