import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import { useTheme } from '../context/ThemeContext';
import { OWN_DEVICE } from '../utils/portal';
import { fmtMsgDate } from './CaseMessages';

// What each can still do on the kept list. `back`: "you have signal", or "the portal is back". View Only: no tickets to add or change, with signal too.
const STILL = {
  fse: (back) => `You can keep working: your updates are kept on this phone. Keep the app open, or open it again when ${back}, and they are sent.`,
  support: (back, viewOnly) => `You can finish a call: that is kept on this phone. Keep the app open, or open it again when ${back}, and it is sent.${viewOnly ? '' : ' A new ticket has to wait until then.'}`,
  branch_manager: (back, viewOnly) => `You can read the tickets.${viewOnly ? '' : ` To add, change or move one, wait until ${back}.`}`,
};

/** Above the list on Home: this is the list kept on the phone, as the portal cannot be reached, or the new one is on its way. */
export default function OfflineBar() {
  const { colors } = useTheme();
  const { user, userRole, viewAs } = useAuth();
  const { tickets, offlineSince, offlineWhy, loadingJobs } = useTickets();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  if (offlineSince) {
    return (
      <View style={styles.bar} accessibilityRole="alert">
        <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
        <Text style={styles.text}>
          {offlineWhy === 'portal' ? 'The portal is not answering right now.' : 'No internet, or the signal is too weak.'} Showing the list saved on {fmtMsgDate(offlineSince)}. {STILL[userRole]?.(offlineWhy === 'portal' ? 'the portal is back' : 'you have signal', user?.viewOnly)}
        </Text>
      </View>
    );
  }
  if (!loadingJobs || !tickets.length || viewAs || !OWN_DEVICE) return null; // no kept list there
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <ActivityIndicator size={18} color={colors.warning} />
      <Text style={styles.text}>Showing your last list. The newest one is loading…</Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.warningBg, borderRadius: 10, padding: 10, marginBottom: 12 },
  text: { flex: 1, color: colors.text, fontSize: 12, fontWeight: '600' },
});
