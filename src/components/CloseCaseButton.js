import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import { useTheme } from '../context/ThemeContext';
import { ConfirmModal, SuccessModal } from './Animated';
import { PORTAL_URL } from '../utils/portal';
import { isDone } from '../utils/ticketUtils';

/**
 * 🔒 Close the ticket's NetSuite case, as on the web Scheduler: only Service Managers and approved closers (a NetSuite token in the
 * portal) see it, only while the case is open in NetSuite. After the work is done it asks the question outright.
 */
export default function CloseCaseButton({ ticket }) {
  const { user, viewAs } = useAuth();
  const { closeNetsuiteCase } = useTickets();
  const { colors } = useTheme();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { ok, title, message }

  const caseNo = (ticket?.jtNo || '').replace(/\D/g, '');
  const open = ticket?.nsStatus && !ticket.nsStatus.closed;
  const seesOnly = !!user?.editBranchIds && !user.editBranchIds.includes(ticket?.branchId); // a Viewing Only branch: the portal refuses it
  if (!PORTAL_URL || !user?.canCloseCase || seesOnly || viewAs || !caseNo) return result ? <Result result={result} onClose={() => setResult(null)} /> : null;
  if (!open && !result) return null;

  const done = isDone(ticket.status);
  const close = async () => {
    setAsking(false);
    setBusy(true);
    try {
      const r = await closeNetsuiteCase(ticket);
      setResult({ ok: true, title: 'Closed in NetSuite', message: r.alreadyClosed ? `Case ${caseNo} was already closed in NetSuite.` : `Case ${caseNo} is now closed in NetSuite.` });
    } catch (e) {
      setResult({ ok: false, title: 'Not closed', message: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {open && (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: done ? colors.danger + '66' : colors.border }]}>
          <View style={styles.row}>
            <Ionicons name="lock-closed-outline" size={20} color={colors.danger} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.text }]}>{done ? 'Done here. Close the NetSuite case too?' : 'NetSuite case still open'}</Text>
              <Text style={[styles.sub, { color: colors.textMuted }]}>
                {`Case ${caseNo} · ${ticket.nsStatus.status || 'open'}. Close it only when the client's concern is fully solved.`}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={[styles.btn, { borderColor: colors.danger }]}
            onPress={() => setAsking(true)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Close NetSuite case ${caseNo}`}
          >
            {busy ? <ActivityIndicator color={colors.danger} /> : <Text style={[styles.btnText, { color: colors.danger }]}>Close NetSuite case</Text>}
          </TouchableOpacity>
        </View>
      )}
      <ConfirmModal
        visible={asking}
        title="Close NetSuite case?"
        message={`Case ${caseNo} becomes CLOSED in NetSuite, with your name on it. The customer gets no email.`}
        confirmLabel="Close case"
        cancelLabel="Not now"
        variant="danger"
        onConfirm={close}
        onCancel={() => setAsking(false)}
      />
      {result && <Result result={result} onClose={() => setResult(null)} />}
    </>
  );
}

function Result({ result, onClose }) {
  return <SuccessModal visible title={result.title} message={result.message} variant={result.ok ? 'success' : 'warning'} onClose={onClose} />;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 12, marginBottom: 14 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  btn: { minHeight: 46, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 14.5, fontWeight: '700' },
});
