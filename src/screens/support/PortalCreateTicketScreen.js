import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTickets } from '../../context/TicketContext';
import { useAuth } from '../../context/AuthContext';
import { isoDay, dayLoad } from '../../utils/ticketUtils';
import { useTheme } from '../../context/ThemeContext';
import { PressableScale, SuccessModal } from '../../components/Animated';

// Support takes the call: the ticket is a Phone or Remote Support job in the portal Scheduler,
// assigned to them. A call that needs a visit is later marked "Proceed to Onsite" on the ticket,
// and the Branch Manager opens the Onsite ticket for an FSE.
const SUPPORT_TYPES = [
  { key: 'hotline', label: 'Phone Support', icon: 'call' },
  { key: 'remote', label: 'Remote Support', icon: 'desktop' },
];
// A Branch Manager creates any work ticket for one of their people (the portal's MANAGER_TYPES).
// shortcut: one day only; a multi-day Installation gets its other days on the web Schedule page
const MANAGER_TYPES = [
  { key: 'onsite', label: 'Onsite', icon: 'car' },
  { key: 'installation', label: 'Installation', icon: 'construct' },
  { key: 'hotline', label: 'Phone Support', icon: 'call' },
  { key: 'remote', label: 'Remote Support', icon: 'desktop' },
  { key: 'others', label: 'Others', icon: 'ellipsis-horizontal' },
];
const dayText = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

const pad = (n) => String(n).padStart(2, '0');
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export default function PortalCreateTicketScreen({ navigation }) {
  const { colors: theme, spacing, radius, shadow, isDark } = useTheme();
  const { userRole } = useAuth();
  const manager = userRole === 'branch_manager';
  const colors = manager ? { ...theme, primary: theme.manager } : theme; // the Branch Manager's purple
  const types = manager ? MANAGER_TYPES : SUPPORT_TYPES;
  const styles = React.useMemo(() => makeStyles(colors, spacing, radius, shadow), [theme, manager]);
  const { team, createTicket, lookupCase, searchCases } = useTickets();

  const [form, setForm] = useState({ jt_no: '', customer: '', location: '', machine: '', serial_no: '', branch_id: '', type: manager ? 'onsite' : 'hotline', status_note: '' });
  const [day, setDay] = useState(new Date());
  const [pickDay, setPickDay] = useState(false);
  // Who does the job, in the order picked: the first is the main employee, the rest go along (as the web's
  // "Select employee(s)"); the portal takes up to 10 more.
  const [staffIds, setStaffIds] = useState([]);
  const togglePerson = (id) => setStaffIds(p => (p.includes(id) ? p.filter(x => x !== id) : p.length > 10 ? p : [...p, id]));
  const [found, setFound] = useState('');
  const [error, setError] = useState('');
  const [finding, setFinding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState('');
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const [cases, setCases] = useState([]);
  const typed = useRef('');   // the newest text, so a slow answer for older text is dropped
  const picked = useRef('');  // the case just chosen: no list for it until the number changes

  // A case from NetSuite fills the form, as on the Scheduler's ticket form.
  const fill = (c) => {
    picked.current = c.caseNumber || '';
    setCases([]);
    // Pre-pick the branch when exactly one branch code starts the case's ES branch ("MAK" in "MAKATI").
    const matches = team.branches.filter(b => (c.branch || '').toUpperCase().startsWith(b.name.toUpperCase()));
    setForm(p => ({
      ...p, jt_no: c.caseNumber || p.jt_no, customer: c.customer || p.customer, location: c.location || p.location,
      machine: c.machine || p.machine, serial_no: c.serial || p.serial_no,
      type: types.some(t => t.key === c.jobType) ? c.jobType : p.type,
      branch_id: p.branch_id || (matches.length === 1 ? matches[0].id : ''),
    }));
    setFound([c.status && `NetSuite: ${c.status}`, c.serviceStatus, c.branch && `Branch ${c.branch}`, c.technician && `Assigned to ${c.technician}`].filter(Boolean).join(' · ') || 'Case found.');
  };

  // While the NetSuite # is typed (2 or more characters), the matching cases show under it.
  useEffect(() => {
    const text = form.jt_no.trim();
    typed.current = text;
    if (text.length < 2 || text === picked.current) { setCases([]); return; }
    const timer = setTimeout(() => {
      searchCases(text)
        .then(list => { if (typed.current === text) setCases(list); })
        .catch(() => { if (typed.current === text) setCases([]); }); // Find still works
    }, 350);
    return () => clearTimeout(timer);
  }, [form.jt_no]);

  // Who can be picked: the chosen branch's people (everyone the manager sees when that branch lists nobody).
  const inBranch = team.staff.filter(s => s.home_branch_id === form.branch_id);
  const people = (inBranch.length ? inBranch : team.staff).slice().sort((a, b) => a.name.localeCompare(b.name));

  const findCase = async () => {
    if (!form.jt_no.trim()) { setError('Type the NetSuite case number first.'); return; }
    setError(''); setFound(''); setFinding(true);
    try {
      fill(await lookupCase(form.jt_no.trim()));
    } catch (e) {
      setError(e.message);
    } finally {
      setFinding(false);
    }
  };

  const save = async (status) => {
    if (!form.branch_id) { setError('Choose a branch.'); return; }
    if (manager && !staffIds.length) { setError('Choose the employee who does the job.'); return; }
    setError(''); setSaving(true);
    try {
      await createTicket({ ...form, status, ...(manager ? { date: isoDay(day), staff_id: staffIds[0], extra_staff_ids: staffIds.slice(1) } : { date: todayIso() }) });
      const names = staffIds.map(id => team.staff.find(s => s.id === id)?.name).filter(Boolean);
      const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || 'the employee';
      setDone(manager ? `Assigned to ${who} on ${dayText(day)}. It is on their Home and in the portal Scheduler now.`
        : status === 'success' ? 'Saved as Successful: solved on the call.' : 'Saved as Pending in the Scheduler.');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={manager ? [colors.manager, '#5B21B6'] : colors.gradientHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>New Ticket</Text>
          <Text style={styles.headerSub}>{manager ? 'A job for one of your people, in the portal Scheduler' : 'Becomes a job in the portal Scheduler'}</Text>
        </View>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Section styles={styles} colors={colors} icon="pricetag-outline" title="NetSuite case">
          <View style={styles.findRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={form.jt_no}
              onChangeText={v => set('jt_no', v)}
              placeholder="Case number, e.g. 10495"
              placeholderTextColor={colors.textLight}
              keyboardType="number-pad"
            />
            <TouchableOpacity style={styles.findBtn} onPress={findCase} disabled={finding} accessibilityRole="button">
              {finding ? <ActivityIndicator color="#fff" /> : <Text style={styles.findText}>Find</Text>}
            </TouchableOpacity>
          </View>
          {cases.length > 0 && (
            <View style={styles.caseList} accessibilityLabel="Matching NetSuite cases">
              {cases.map(c => (
                <TouchableOpacity key={c.caseNumber} style={styles.caseRow} onPress={() => fill(c)} accessibilityRole="button">
                  <View style={styles.caseTop}>
                    <Text style={styles.caseNo}>
                      {c.caseNumber}
                      {/* Closed cases are marked as on the web calendar; an open one shows its case status */}
                      <Text style={styles.caseSub}>{`  ·  ${/closed/i.test(c.status || '') ? '🔒 Closed' : [c.status, c.serviceStatus].filter(Boolean).join(' · ') || 'Open'}`}</Text>
                    </Text>
                    {!!c.branch && <Text style={styles.caseBranch}>{c.branch}</Text>}
                  </View>
                  <Text style={styles.caseClient} numberOfLines={1}>{c.customer || 'No client name'}{c.technician ? ` · ${c.technician}` : ''}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          {!!found && <Text style={styles.found}>{found}</Text>}
          <Field styles={styles} colors={colors} label="Client" value={form.customer} onChangeText={v => set('customer', v)} placeholder="Company or client name" />
          <Field styles={styles} colors={colors} label="Location" value={form.location} onChangeText={v => set('location', v)} placeholder="Address or site" />
          <Field styles={styles} colors={colors} label="Machine" value={form.machine} onChangeText={v => set('machine', v)} placeholder="e.g. Epson SureColor S40600" />
          <Field styles={styles} colors={colors} label="Serial number" value={form.serial_no} onChangeText={v => set('serial_no', v)} placeholder="Serial" />
        </Section>

        <Section styles={styles} colors={colors} icon={manager ? 'briefcase-outline' : 'call-outline'} title={manager ? 'The job' : 'The call'}>
          <Text style={styles.label}>Type</Text>
          <View style={styles.chips}>
            {types.map(t => {
              const on = form.type === t.key;
              return (
                <TouchableOpacity key={t.key} style={[styles.chip, on && styles.chipOn]} onPress={() => set('type', t.key)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Ionicons name={t.icon} size={15} color={on ? '#fff' : colors.textMuted} />
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {manager && (
            <>
              <Text style={styles.label}>Day</Text>
              <TouchableOpacity style={styles.dayBtn} onPress={() => setPickDay(true)} accessibilityRole="button" accessibilityLabel={`Day: ${dayText(day)}. Tap to change`}>
                <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                <Text style={styles.dayText}>{dayText(day)}</Text>
                <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              </TouchableOpacity>
              {pickDay && (
                <DateTimePicker
                  value={day}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'inline' : 'default'}
                  themeVariant={isDark ? 'dark' : 'light'}
                  onChange={(_, picked) => { if (Platform.OS === 'android') setPickDay(false); if (picked) setDay(picked); }}
                />
              )}
            </>
          )}
          <Text style={styles.label}>Branch</Text>
          <View style={styles.chips}>
            {team.branches.map(b => {
              const on = form.branch_id === b.id;
              return (
                <TouchableOpacity key={b.id} style={[styles.chip, on && styles.chipOn]} onPress={() => set('branch_id', b.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{b.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {manager && (
            <>
              <Text style={styles.label}>Employees{staffIds.length ? ` (${staffIds.length} picked)` : ''}</Text>
              {!!form.branch_id && <Text style={styles.hint}>Tap everyone who goes. The first one you tap is the main employee.</Text>}
              {!form.branch_id ? (
                <Text style={styles.hint}>Choose a branch to see its people.</Text>
              ) : people.map(s => {
                const on = staffIds.includes(s.id);
                const main = staffIds[0] === s.id;
                const load = dayLoad(team.jobs, s.id, isoDay(day));
                return (
                  <TouchableOpacity key={s.id} style={[styles.person, on && styles.personOn, load.off && { opacity: 0.55 }]} onPress={() => togglePerson(s.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.personName}>{s.name}</Text>
                      <Text style={[styles.personLoad, { color: load.free ? colors.success : load.off ? colors.textMuted : colors.warning }]}>{load.text}</Text>
                    </View>
                    {main && <Text style={styles.mainTag}>Main</Text>}
                    <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.primary : colors.textLight} />
                  </TouchableOpacity>
                );
              })}
            </>
          )}
          <Field styles={styles} colors={colors} label="Concern / notes" value={form.status_note} onChangeText={v => set('status_note', v)} placeholder="What the client reported" multiline />
        </Section>

        {!!error && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={16} color={colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.actions}>
          {!manager && (
            <PressableScale style={[styles.btn, styles.btnOutline]} onPress={() => save('success')} disabled={saving}>
              <Ionicons name="checkmark-done" size={18} color={colors.success} />
              <Text style={[styles.btnText, { color: colors.success }]}>Solved by phone</Text>
            </PressableScale>
          )}
          <PressableScale style={[styles.btn, { backgroundColor: colors.primary }]} onPress={() => save('pending')} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Ionicons name="add-circle" size={18} color="#fff" />}
            <Text style={[styles.btnText, { color: '#fff' }]}>{manager ? 'Create and assign' : 'Create Ticket'}</Text>
          </PressableScale>
        </View>
        <View style={{ height: 40 }} />
      </ScrollView>

      <SuccessModal
        visible={!!done}
        title="Ticket saved"
        message={done}
        variant="success"
        onClose={() => { setDone(''); navigation.goBack(); }}
      />
    </View>
  );
}

function Section({ styles, colors, icon, title, children }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name={icon} size={18} color={colors.primary} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Field({ styles, colors, label, multiline, ...props }) {
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={[styles.input, multiline && styles.multiline]} placeholderTextColor={colors.textLight} multiline={multiline} {...props} />
    </View>
  );
}

const makeStyles = (colors, spacing, radius, shadow) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingTop: 54, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  backBtn: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#fff' },
  headerSub: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  scroll: { padding: spacing.lg },
  section: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6, marginTop: 4 },
  input: { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15, color: colors.text },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  findRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  findBtn: { minWidth: 72, height: 48, borderRadius: radius.md, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.md },
  findText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  found: { marginTop: 8, fontSize: 12.5, color: colors.success, fontWeight: '600' },
  caseList: { marginTop: 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  caseRow: { paddingHorizontal: spacing.md, paddingVertical: 10, minHeight: 48, borderBottomWidth: 1, borderBottomColor: colors.border },
  caseTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  caseNo: { fontSize: 14, fontWeight: '800', color: colors.text },
  caseSub: { fontSize: 12.5, fontWeight: '500', color: colors.textMuted },
  caseBranch: { fontSize: 11, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.5 },
  caseClient: { fontSize: 12.5, color: colors.textMuted, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
  chipTextOn: { color: '#fff', fontWeight: '700' },
  hint: { fontSize: 13, color: colors.textMuted, marginBottom: 6 },
  dayBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt, marginBottom: 6 },
  dayText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
  personOn: { borderColor: colors.primary, borderWidth: 1.5, backgroundColor: colors.primary + '12' },
  personName: { fontSize: 14.5, fontWeight: '600', color: colors.text },
  personLoad: { fontSize: 12, marginTop: 2 },
  mainTag: { fontSize: 11, fontWeight: '800', color: colors.primary, backgroundColor: colors.primary + '1A', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.dangerBg, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  errorText: { flex: 1, color: colors.danger, fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: spacing.md },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.md, minHeight: 52 },
  btnOutline: { backgroundColor: colors.successBg, borderWidth: 1, borderColor: colors.success },
  btnText: { fontSize: 14.5, fontWeight: '700' },
});
