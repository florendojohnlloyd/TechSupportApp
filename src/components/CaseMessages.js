import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useTickets } from '../context/TicketContext';
import { useAuth } from '../context/AuthContext';
import { PORTAL_URL, intakeMessageOf } from '../utils/portal';

// A ticket's NetSuite case messages, as the web ticket's Report panel shows them (JobReportPanel).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-07 16:31" → "Nov 07, 2026 4:31 PM" (no time-zone shifting), as the web. */
export const fmtMsgDate = (s) => {
  const m = (s || '').match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?/);
  if (!m) return s || '';
  const day = `${MONTHS[Number(m[2]) - 1] || m[2]} ${m[3]}, ${m[1]}`;
  if (!m[4]) return day;
  const h = Number(m[4]);
  return `${day} ${h % 12 || 12}:${m[5]} ${h < 12 ? 'AM' : 'PM'}`;
};

/** Lead of a report added from the portal (shared token): "Report by <name> (via Portal):", as the web's JobReportPanel. */
const VIA_PORTAL = /^\s*Report by (.{1,80}?) \(via Portal\):/;
const MAX_REPORT = 4000; // the portal's MAX_REPORT_LENGTH

/** The web's tag on a message; `intakeId` is the oldest message with a "Location:" line (the Viber/hotline intake). */
export const msgTag = (m, intakeId) => {
  const viaPortal = (m.text || '').match(VIA_PORTAL);
  if (viaPortal) return { incoming: false, label: `Outgoing · ${viaPortal[1]} (via Portal)` };
  const intake = m.id === intakeId ? ' (Intake)' : '';
  if (m.incoming === true) return { incoming: true, label: `Incoming · Customer${intake}` };
  if (m.incoming === false) return { incoming: false, label: `Outgoing · ${m.author || 'Support Rep'}${intake}` };
  return { incoming: m.id === intakeId, label: m.id === intakeId ? 'Intake' : 'Message' };
};

/**
 * Loads the messages of the ticket's case: null when there is nothing to show (demo mode, no case, or the portal says
 * no: a technician may read only their own tickets' cases, and a portal before 2026-12-02 lets only job editors read).
 */
export function useCaseMessages(jtNo) {
  const { caseMessages } = useTickets();
  const caseNo = (jtNo || '').replace(/\D/g, '');
  const [state, setState] = useState(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    if (!PORTAL_URL || !caseNo) { setState(null); return undefined; }
    let live = true;
    const reload = () => setLoads(n => n + 1);
    setState(s => ({ caseNo, messages: s?.caseNo === caseNo ? s.messages : null, note: '', reload }));
    caseMessages(caseNo)
      .then(messages => live && setState({ caseNo, messages, note: '', reload }))
      .catch(e => live && setState(e.status === 403 ? null : {
        caseNo, messages: [], note: e.data?.code === 'NOT_CONFIGURED' ? "NetSuite isn't set up yet." : e.message, reload,
      }));
    return () => { live = false; };
  }, [caseNo, loads]);
  return state;
}

/** ✍️ Add report, as the web Report panel: an internal reply on the case (never sent to the customer). */
function AddReport({ caseNo, onAdded }) {
  const { user, viewAs } = useAuth();
  const { addCaseReport } = useTickets();
  const { colors } = useTheme();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  if (!user?.canAddReports || viewAs || !caseNo) return null;

  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await addCaseReport(caseNo, draft.trim());
      setDraft('');
      setMsg({ ok: true, text: `Report added to case ${caseNo}.` });
      onAdded?.();
    } catch (e) {
      setMsg({ ok: false, text: e.offline ? 'No internet. The report is not sent yet and stays here: press Add report again when you have signal.' : e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.report, { borderColor: colors.border }]}>
      <View style={styles.meta}>
        <Text style={[styles.reportTitle, { color: colors.text }]}>✍️ Add report</Text>
        <Text style={[styles.date, { color: colors.textMuted }]}>🔒 Internal only · not sent to the customer</Text>
      </View>
      <TextInput
        value={draft}
        onChangeText={(t) => { setDraft(t); if (msg && !msg.ok) setMsg(null); }}
        maxLength={MAX_REPORT}
        multiline
        editable={!busy}
        placeholder="e.g. Replaced the fuser unit, test print OK. Client advised to use the original ink."
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Report for the NetSuite case"
        style={[styles.reportInput, { color: colors.text, borderColor: colors.border }]}
      />
      {!!msg && (
        <Text accessibilityRole={msg.ok ? undefined : 'alert'} style={[styles.reportMsg, { color: msg.ok ? '#047857' : '#B91C1C' }]}>
          {msg.ok ? '✓ ' : '⚠️ '}{msg.text}
        </Text>
      )}
      <TouchableOpacity
        onPress={send}
        disabled={busy || !draft.trim()}
        accessibilityRole="button"
        style={[styles.reportBtn, { opacity: busy || !draft.trim() ? 0.5 : 1 }]}
      >
        {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.reportBtnText}>Add report</Text>}
      </TouchableOpacity>
    </View>
  );
}

/** The list: newest first and in full (LATEST), older ones three lines each, opened by a tap. Add report above it. */
export default function CaseMessageList({ caseNo, messages, note, reload }) {
  return (
    <>
      <AddReport caseNo={caseNo} onAdded={reload} />
      <Messages messages={messages} note={note} />
    </>
  );
}

function Messages({ messages, note }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(new Set());
  const toggle = (id) => setOpen(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  if (note) return <Text style={[styles.empty, { color: colors.textMuted }]}>{note}</Text>;
  if (!messages) return <Text style={[styles.empty, { color: colors.textMuted }]}>Loading messages from NetSuite…</Text>;
  if (!messages.length) return <Text style={[styles.empty, { color: colors.textMuted }]}>This case has no messages yet.</Text>;

  const intakeId = intakeMessageOf(messages)?.id;
  return messages.map((m, i) => {
    const tag = msgTag(m, intakeId);
    const latest = i === 0;
    const isOpen = latest || open.has(m.id);
    return (
      <View key={m.id}>
        {i === 1 && <Text style={[styles.older, { color: colors.textMuted }]}>OLDER MESSAGES · TAP TO EXPAND</Text>}
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={latest}
          onPress={() => toggle(m.id)}
          accessibilityState={latest ? undefined : { expanded: isOpen }}
          style={[styles.msg, { borderColor: latest ? '#93C5FD' : colors.border, borderLeftColor: tag.incoming ? '#F59E0B' : '#3B82F6' }]}
        >
          <View style={styles.meta}>
            <View style={styles.tags}>
              <Text style={[styles.tag, tag.incoming ? styles.tagIn : styles.tagOut]}>{tag.label}</Text>
              {latest && <Text style={[styles.tag, styles.tagNew]}>LATEST</Text>}
            </View>
            {!!m.date && <Text style={[styles.date, { color: colors.textMuted }]}>{fmtMsgDate(m.date)}</Text>}
          </View>
          {/* The writer's name is in the tag, so the "Report by … (via Portal):" lead is not repeated (as the web) */}
          <Text style={[styles.text, { color: colors.text }]} numberOfLines={isOpen ? undefined : 3}>{(m.text || '').replace(VIA_PORTAL, '').trim()}</Text>
        </TouchableOpacity>
      </View>
    );
  });
}

const styles = StyleSheet.create({
  empty: { fontSize: 14, lineHeight: 21 },
  older: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, marginTop: 4, marginBottom: 8 },
  msg: { borderWidth: 1, borderLeftWidth: 4, borderRadius: 10, padding: 10, marginBottom: 10 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  tagIn: { color: '#92400E', backgroundColor: '#FEF3C7' },
  tagOut: { color: '#1E40AF', backgroundColor: '#DBEAFE' },
  tagNew: { color: '#FFFFFF', backgroundColor: '#2563EB' },
  date: { fontSize: 11, fontWeight: '600' },
  text: { fontSize: 13.5, lineHeight: 20 },
  report: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12, gap: 8 },
  reportTitle: { fontSize: 13, fontWeight: '800' },
  reportInput: { borderWidth: 1, borderRadius: 8, padding: 10, minHeight: 72, fontSize: 14, textAlignVertical: 'top' },
  reportMsg: { fontSize: 12.5, lineHeight: 18 },
  reportBtn: { alignSelf: 'flex-end', minHeight: 44, minWidth: 120, paddingHorizontal: 16, borderRadius: 10, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  reportBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
