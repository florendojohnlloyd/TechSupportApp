import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTickets } from '../../context/TicketContext';
import { useAuth } from '../../context/AuthContext';
import { isoDay, dayLoad, jobFields, wasOf, NOTE_LABEL, PORTAL_STATUSES } from '../../utils/ticketUtils';
import { newTicketStatus, portalStatusFor } from '../../utils/reports';
import { newId } from '../../utils/saves';
import { pendingTextOf } from '../../utils/portal';
import { useTheme } from '../../context/ThemeContext';
import { PressableScale, SuccessModal, ConfirmModal } from '../../components/Animated';
import WebDateInput from '../../components/WebDateInput';

// Support takes the call: the ticket is a Phone or Remote Support job in the portal Scheduler,
// assigned to them. A call that needs a visit is later marked "Proceed to Onsite" on the ticket,
// and the Branch Manager opens the Onsite ticket for an FSE.
const SUPPORT_TYPES = [
  { key: 'hotline', label: 'Phone Support', icon: 'call' },
  { key: 'remote', label: 'Remote Support', icon: 'desktop' },
];
// A Branch Manager is a job editor of the web Scheduler: the same job ticket as its form (JobModal), saved
// with its own job API, so its fields and rules apply here too.
const MANAGER_TYPES = [
  { key: 'installation', label: 'Installation', icon: 'construct' },
  { key: 'onsite', label: 'Onsite', icon: 'car' },
  { key: 'hotline', label: 'Phone Support', icon: 'call' },
  { key: 'remote', label: 'Remote Support', icon: 'desktop' },
  { key: 'others', label: 'Others', icon: 'ellipsis-horizontal' },
  { key: 'leave', label: 'On Leave', icon: 'umbrella' },
  { key: 'absent', label: 'Mark Absent', icon: 'close-circle' },
];
const MAX_INSTALL_DAYS = 14; // as the web's job-days rule

const dayText = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const pad = (n) => String(n).padStart(2, '0');
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dateOf = (iso) => (iso ? new Date(`${iso}T00:00:00`) : null);
const daysBetween = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 86400000);

/** The web ticket form's checks (JobModal.validate), for a Branch Manager's job. */
export function jobError(f, staffIds) {
  const absence = f.type === 'leave' || f.type === 'absent';
  const field = f.type === 'onsite' || f.type === 'installation';
  if (!f.type) return 'Job type is required.';
  if (!staffIds.length) return 'Employee is required.';
  if (!absence) {
    if (field && !f.jt_no.trim()) return 'Netsuite# is required for this job type.';
    if (!f.branch_id) return 'Branch is required.';
    if (field && !f.customer.trim()) return 'Customer name is required.';
  }
  if (f.type === 'others' && !f.type_other.trim()) return 'Please describe the service.';
  if (f.type === 'installation' && f.end_date) {
    if (f.end_date < f.date) return "Est. End Date can't be before the Date.";
    if (daysBetween(f.date, f.end_date) + 1 > MAX_INSTALL_DAYS) return `An installation can cover up to ${MAX_INSTALL_DAYS} days.`;
  }
  if (!absence && NOTE_LABEL[f.status] && !f.status_note.trim()) {
    return f.status === 'fail' ? 'Please add a note for Proceed to Onsite.' : 'Please provide a reason for cancellation.';
  }
  return null;
}

export default function PortalCreateTicketScreen({ navigation, route }) {
  const { colors: theme, spacing, radius, shadow, isDark } = useTheme();
  const { user, userRole } = useAuth();
  const manager = userRole === 'branch_manager';
  const colors = manager ? { ...theme, primary: theme.manager } : theme; // the Branch Manager's purple
  const types = manager ? MANAGER_TYPES : SUPPORT_TYPES;
  const styles = React.useMemo(() => makeStyles(colors, spacing, radius, shadow), [theme, manager]);
  const { team, createTicket, lookupCase, searchCases, getTicket, saveJob, deleteJob } = useTickets();

  // A Branch Manager opening an existing ticket edits it (the web's Edit Job Ticket).
  // Kept from the first render, so the screen stays the Edit form while the list reloads (e.g. after Delete).
  const [editing] = useState(() => (manager && route?.params?.ticketId ? getTicket(route.params.ticketId)?.job || null : null));
  // A new ticket's own id, the same with each try: when the answer to a save gets lost, saving again makes no second ticket.
  const [id, setId] = useState(newId);
  const sent = useRef([]); // what this form has sent so far: a save that failed can have arrived
  // The branches this person may change tickets of, and the one the ticket already has.
  const branches = team.branches.filter(b => !user?.editBranchIds || user.editBranchIds.includes(b.id) || b.id === editing?.branch_id);
  const [rawForm, setForm] = useState(() => ({
    jt_no: editing?.jt_no || '', customer: editing?.customer || '', location: editing?.location || '',
    machine: editing?.machine || '', serial_no: editing?.serial_no || '', branch_id: editing?.branch_id || '',
    type: editing?.type || (manager ? 'onsite' : 'hotline'), type_other: editing?.type_other || '',
    status: editing?.status || '', status_note: editing?.status_note || '',
    jt_url: editing?.jt_url || '', end_date: editing?.end_date || '',
  }));
  // Until one is picked, a new ticket's status goes by its job type.
  const form = { ...rawForm, status: rawForm.status || newTicketStatus(rawForm.type) };
  const [day, setDay] = useState(dateOf(editing?.date) || new Date());
  const [pickDay, setPickDay] = useState(false);
  const [pickEnd, setPickEnd] = useState(false);
  // Who does the job, in the order picked: the first is the main employee, the rest go along (as the web's
  // "Select employee(s)"); the portal takes up to 10 more.
  const [staffIds, setStaffIds] = useState(() => (editing ? [editing.staff_id, ...(editing.extra_staff_ids || [])].filter(Boolean) : []));
  const togglePerson = (id) => setStaffIds(p => (p.includes(id) ? p.filter(x => x !== id) : p.length > 10 ? p : [...p, id]));
  const [found, setFound] = useState('');
  const [error, setError] = useState('');
  const [finding, setFinding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState('');
  const [askDelete, setAskDelete] = useState(false);
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const [cases, setCases] = useState([]);
  const [searching, setSearching] = useState(false);
  const typed = useRef('');   // the newest text, so a slow answer for older text is dropped
  const picked = useRef(editing?.jt_no || '');  // the case just chosen: no list for it until the number changes

  const absence = manager && (form.type === 'leave' || form.type === 'absent');
  const iso = isoDay(day);

  // A case from NetSuite fills the form, as on the Scheduler's ticket form.
  const fill = (c) => {
    picked.current = c.caseNumber || '';
    setCases([]);
    // Pre-pick the branch when exactly one branch code starts the case's ES branch ("MAK" in "MAKATI").
    const matches = branches.filter(b => (c.branch || '').toUpperCase().startsWith(b.name.toUpperCase()));
    setForm(p => ({
      ...p, jt_no: c.caseNumber || p.jt_no, customer: c.customer || p.customer, location: c.location || p.location,
      machine: c.machine || p.machine, serial_no: c.serial || p.serial_no, jt_url: c.url || p.jt_url,
      type: types.some(t => t.key === c.jobType) ? c.jobType : p.type,
      branch_id: p.branch_id || (matches.length === 1 ? matches[0].id : ''),
    }));
    setFound([c.status && `NetSuite: ${c.status}`, c.serviceStatus, c.branch && `Branch ${c.branch}`, c.technician && `Assigned to ${c.technician}`].filter(Boolean).join(' · ') || 'Case found.');
  };

  // While the NetSuite # is typed (2 or more characters), the matching cases show under it.
  useEffect(() => {
    const text = form.jt_no.trim();
    typed.current = text;
    if (text.length < 2 || text === picked.current) { setCases([]); setSearching(false); return; }
    setSearching(true); // shown from the first keystroke: NetSuite can take a few seconds
    const timer = setTimeout(() => {
      searchCases(text)
        .then(list => { if (typed.current === text) setCases(list); })
        .catch(() => { if (typed.current === text) setCases([]); }) // Find still works
        .finally(() => { if (typed.current === text) setSearching(false); });
    }, 350);
    return () => clearTimeout(timer);
  }, [form.jt_no]);

  // Who can be picked: the chosen branch's people (everyone the manager sees when that branch lists nobody,
  // or for a leave / absence, which needs no branch), and whoever is picked already: someone from another branch stayed
  // the main employee without being shown (2026-12-26). One outside the manager's own list has only the ticket's name.
  const inBranch = team.staff.some(s => s.home_branch_id === form.branch_id);
  const people = [
    ...team.staff.filter(s => !inBranch || s.home_branch_id === form.branch_id || staffIds.includes(s.id)),
    ...staffIds.filter(id => !team.staff.some(s => s.id === id))
      .map(id => ({ id, name: (id === editing?.staff_id && editing.staff_name) || 'Employee of another branch' })),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const showPeople = !!form.branch_id || absence;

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

  const names = () => {
    const list = staffIds.map(id => people.find(s => s.id === id)?.name).filter(Boolean);
    return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] || 'the employee';
  };

  // Support: a Phone / Remote Support ticket for themself, through the portal's /team.
  const saveSupport = async (status) => {
    if (!form.branch_id) { setError('Choose a branch.'); return; }
    setError(''); setSaving(true);
    const tries = sent.current;
    sent.current = [...tries, form];
    try {
      // `already`: the ticket as it is, when an earlier try made it and its answer got lost. It can have another status, and
      // not have what was changed here after that try.
      const { already } = await createTicket({ ...form, id, status, date: todayIso() });
      const { portalStatus: made = already?.status || status, job = already || form } = getTicket(id) || {};
      const text = (v) => (v || '').trim();
      const left = ['type', 'jt_no', 'customer', 'location', 'machine', 'serial_no', 'branch_id', 'status_note']
        .some(k => tries.some(t => text(job[k]) === text(t[k]) && text(form[k]) !== text(t[k])));
      setId(newId());
      sent.current = [];
      setDone(left ? 'An earlier try already made this ticket, with what the form had then. What you changed after it is not saved: please ask your Service Manager to change the ticket.'
        : made === 'support' ? 'Saved as Ongoing Support in the Scheduler.' : 'Saved as Done: solved on the call.');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // Branch Manager: the web form's save (JobModal.handleSave) through the web's own job API.
  const saveManager = async () => {
    const f = { ...form, date: iso };
    const problem = jobError(f, staffIds);
    if (problem) { setError(problem); return; }
    setError(''); setSaving(true);
    const job = jobFields(f, staffIds, team.staff, editing), tries = sent.current;
    sent.current = [...tries, job];
    try {
      await saveJob({
        ...job,
        // An edit also sends the ticket as it was opened: the portal keeps what someone else saved since. (`status_was`:
        // a portal from before `was`.) `tries`: the same for a new ticket that an earlier try already made.
        ...(editing ? { id: editing.id, status_was: editing.status, was: wasOf(editing) } : { id, tries }),
      });
      setId(newId());
      sent.current = [];
      setDone(editing ? 'Saved. The portal Scheduler shows the change now.'
        : absence ? `${names()}: ${f.type === 'leave' ? 'on leave' : 'absent'} on ${dayText(day)}.`
          : `Assigned to ${names()} on ${dayText(day)}. It is on their Home and in the portal Scheduler now.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setAskDelete(false); setSaving(true);
    try {
      await deleteJob(editing.id);
      setDone('Ticket deleted.');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // On web the row holds the browser's own date field (web: its value, min and onChange), as the picker renders nothing there.
  const dateButton = (label, value, onPress, extra, web) => (Platform.OS === 'web' ? (
    <View style={styles.dayBtn}>
      <Ionicons name="calendar-outline" size={18} color={colors.primary} />
      <WebDateInput label={label} style={styles.dayText} {...web} />
      {extra}
    </View>
  ) : (
    <TouchableOpacity style={styles.dayBtn} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Tap to change`}>
      <Ionicons name="calendar-outline" size={18} color={colors.primary} />
      <Text style={styles.dayText}>{value}</Text>
      {extra}
      <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  ));

  return (
    <View style={styles.container}>
      <LinearGradient colors={manager ? [colors.manager, '#5B21B6'] : colors.gradientHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{editing ? 'Edit Ticket' : 'New Ticket'}</Text>
          <Text style={styles.headerSub}>{manager ? 'A job ticket in the portal Scheduler, as on the web' : 'Becomes a job in the portal Scheduler'}</Text>
        </View>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {user?.viewOnly && <Text style={styles.hint}>Your access is View Only, so you can't add or change tickets. If you need to, ask your Scheduler admin.</Text>}
        {manager && (
          <Section styles={styles} colors={colors} icon="briefcase-outline" title="Job Type">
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
            {form.type === 'others' && (
              <Field styles={styles} colors={colors} label="Describe Service" value={form.type_other} onChangeText={v => set('type_other', v)} placeholder="e.g. Delivery of spare parts" />
            )}
          </Section>
        )}

        {!absence && (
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
            {searching && (
              <View style={styles.searching} accessibilityLiveRegion="polite">
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.searchingText}>Searching NetSuite…</Text>
              </View>
            )}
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
            <Field styles={styles} colors={colors} label="Customer Name" value={form.customer} onChangeText={v => set('customer', v)} placeholder="Company or client name" />
            <Field styles={styles} colors={colors} label="Location / Department" value={form.location} onChangeText={v => set('location', v)} placeholder="Address or site" />
            <Field styles={styles} colors={colors} label="Machine Model" value={form.machine} onChangeText={v => set('machine', v)} placeholder="e.g. Epson SureColor S40600" />
            <Field styles={styles} colors={colors} label="Serial Number" value={form.serial_no} onChangeText={v => set('serial_no', v)} placeholder="Serial" />
          </Section>
        )}

        <Section styles={styles} colors={colors} icon={manager ? 'people-outline' : 'call-outline'} title={manager ? 'When and who' : 'The call'}>
          {!manager && (
            <>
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
            </>
          )}
          {manager && (
            <>
              <Text style={styles.label}>Date</Text>
              {dateButton('Date', dayText(day), () => setPickDay(true), null, { value: iso, onChange: v => setDay(dateOf(v)) })}
              {pickDay && (
                <DateTimePicker value={day} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'} themeVariant={isDark ? 'dark' : 'light'}
                  onChange={(_, d) => { setPickDay(false); if (d) setDay(d); }} /* iPhone's inline calendar stays open until a day is picked */ />
              )}
              {form.type === 'installation' && (
                <>
                  <Text style={styles.label}>Est. End Date (if more than one day)</Text>
                  {dateButton('Est. End Date', form.end_date ? dayText(dateOf(form.end_date)) : 'One day only', () => setPickEnd(true),
                    form.end_date > iso ? <Text style={styles.daysTag}>{daysBetween(iso, form.end_date) + 1} days</Text> : null,
                    { value: form.end_date, min: iso, onChange: v => set('end_date', v) })}
                  {!!form.end_date && (
                    <TouchableOpacity onPress={() => set('end_date', '')} style={styles.clearBtn} accessibilityRole="button">
                      <Text style={styles.clearText}>Clear end date</Text>
                    </TouchableOpacity>
                  )}
                  {pickEnd && (
                    <DateTimePicker value={dateOf(form.end_date) || day} mode="date" minimumDate={day} display={Platform.OS === 'ios' ? 'inline' : 'default'} themeVariant={isDark ? 'dark' : 'light'}
                      onChange={(_, d) => { setPickEnd(false); if (d) set('end_date', isoDay(d)); }} />
                  )}
                </>
              )}
            </>
          )}
          {!absence && (
            <>
              <Text style={styles.label}>Branch Serviced</Text>
              <View style={styles.chips}>
                {branches.map(b => {
                  const on = form.branch_id === b.id;
                  return (
                    <TouchableOpacity key={b.id} style={[styles.chip, on && styles.chipOn]} onPress={() => set('branch_id', b.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{b.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}
          {manager && (
            <>
              <Text style={styles.label}>{absence ? 'Employee' : 'Employees'}{staffIds.length ? ` (${staffIds.length} picked)` : ''}</Text>
              {showPeople && !absence && <Text style={styles.hint}>Tap everyone who goes. The first one you tap is the main employee.</Text>}
              {!showPeople ? (
                <Text style={styles.hint}>Choose a branch to see its people.</Text>
              ) : people.map(s => {
                const on = staffIds.includes(s.id);
                const main = staffIds[0] === s.id;
                // When editing, this ticket itself doesn't count as the person's other work that day.
                const load = dayLoad(editing ? team.jobs.filter(j => j.id !== editing.id) : team.jobs, s.id, iso);
                return (
                  <TouchableOpacity key={s.id} style={[styles.person, on && styles.personOn, load.off && { opacity: 0.55 }]}
                    onPress={() => (absence ? setStaffIds(on ? [] : [s.id]) : togglePerson(s.id))}
                    accessibilityRole={absence ? 'radio' : 'checkbox'} accessibilityState={absence ? { selected: on } : { checked: on }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.personName}>{s.name}</Text>
                      <Text style={[styles.personLoad, { color: load.free ? colors.success : load.off ? colors.textMuted : colors.warning }]}>{load.text}</Text>
                    </View>
                    {main && !absence && <Text style={styles.mainTag}>Main</Text>}
                    <Ionicons name={on ? (absence ? 'radio-button-on' : 'checkbox') : (absence ? 'radio-button-off' : 'square-outline')} size={22} color={on ? colors.primary : colors.textLight} />
                  </TouchableOpacity>
                );
              })}
            </>
          )}
          {!manager && (
            <Field styles={styles} colors={colors} label="Concern / notes" value={form.status_note} onChangeText={v => set('status_note', v)} placeholder="What the client reported" multiline />
          )}
        </Section>

        {manager && !absence && (
          <Section styles={styles} colors={colors} icon="flag-outline" title="Status">
            {/* As the web: Rescheduled is set only by Reschedule, so it shows what happened instead of the buttons. */}
            {form.status === 'rescheduled' ? (
              <Text style={styles.found}>↻ Rescheduled{form.status_note ? `\n${form.status_note}` : ''}</Text>
            ) : (
            <View style={styles.chips}>
              {PORTAL_STATUSES.map(s => {
                const on = form.status === s.key;
                return (
                  <TouchableOpacity key={s.key} style={[styles.chip, on && styles.chipOn]} onPress={() => set('status', s.key)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{s.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            )}
            {!!NOTE_LABEL[form.status] && (
              <Field styles={styles} colors={colors} label={`${NOTE_LABEL[form.status]} (required)`} value={form.status_note} onChangeText={v => set('status_note', v)} placeholder="Type the note" multiline />
            )}
            {form.status === 'pending' && !!pendingTextOf(editing) && (
              <Text style={styles.found}>{`⏳ Pending on the web: ${pendingTextOf(editing)}\nSaving keeps it; change it on the web.`}</Text>
            )}
          </Section>
        )}

        {!!error && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={16} color={colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {!user?.viewOnly && (
        <View style={styles.actions}>
          {!manager && (
            <PressableScale style={[styles.btn, styles.btnOutline]} onPress={() => saveSupport(portalStatusFor('CLOSED', { jobType: form.type }))} disabled={saving}>
              <Ionicons name="checkmark-done" size={18} color={colors.success} />
              <Text style={[styles.btnText, { color: colors.success }]}>Solved by phone</Text>
            </PressableScale>
          )}
          <PressableScale style={[styles.btn, { backgroundColor: colors.primary }]} onPress={() => (manager ? saveManager() : saveSupport('support'))} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Ionicons name={editing ? 'save-outline' : 'add-circle'} size={18} color="#fff" />}
            <Text style={[styles.btnText, { color: '#fff' }]}>{editing ? 'Save changes' : manager ? 'Create and assign' : 'Create Ticket'}</Text>
          </PressableScale>
        </View>
        )}
        {editing && !user?.viewOnly && (
          <TouchableOpacity style={styles.deleteBtn} onPress={() => setAskDelete(true)} disabled={saving} accessibilityRole="button">
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <Text style={[styles.btnText, { color: colors.danger }]}>Delete ticket</Text>
          </TouchableOpacity>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      <ConfirmModal
        visible={askDelete}
        title="Delete Job Ticket?"
        message="It is removed from the portal Scheduler for everyone. The NetSuite case is not changed."
        confirmLabel="Delete ticket"
        cancelLabel="Keep it"
        variant="danger"
        onConfirm={remove}
        onCancel={() => setAskDelete(false)}
      />
      <SuccessModal
        visible={!!done}
        title={done === 'Ticket deleted.' ? 'Deleted' : 'Ticket saved'}
        message={done}
        variant="success"
        onClose={() => { const gone = done === 'Ticket deleted.'; setDone(''); gone ? navigation.popToTop() : navigation.goBack(); }}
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
  searching: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  searchingText: { fontSize: 12.5, color: colors.textMuted, fontWeight: '600' },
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
  daysTag: { fontSize: 12, fontWeight: '700', color: colors.primary },
  clearBtn: { alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 6 },
  clearText: { fontSize: 13, fontWeight: '600', color: colors.primary },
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
  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, marginTop: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.danger + '66', backgroundColor: colors.dangerBg },
});
