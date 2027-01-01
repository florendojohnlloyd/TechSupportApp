import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, Platform, ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useAuth } from '../../context/AuthContext';
import { useTickets } from '../../context/TicketContext';
import { useTheme } from '../../context/ThemeContext';
import { getStatusColor, getStatusLabel, isDone, nsLabel, statusColorOf, statusLabelOf, dayLoad, fullDateOf, NOTE_LABEL } from '../../utils/ticketUtils';
import { PORTAL_URL } from '../../utils/portal';
import { newId } from '../../utils/saves';
import { AnimatedCard, PressableScale, ConfirmModal, SuccessModal } from '../../components/Animated';
import CloseCaseButton from '../../components/CloseCaseButton';
import CaseMessageList, { useCaseMessages } from '../../components/CaseMessages';
import WebDateInput from '../../components/WebDateInput';

const FSE_LIST = [{ id: '3', name: 'Juan dela Cruz' }];

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const formatDate = (date) => {
  return date.toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric'
  });
};

export default function BMTicketDetailScreen({ route, navigation }) {
  const { colors, spacing, radius, shadow, isDark } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors, spacing, radius, shadow), [colors]);

  const { ticketId } = route.params;
  const { user } = useAuth();
  const { getTicket, updateTicket, team, assignTicket, createTicket, loadingJobs } = useTickets();
  const [portalAction, setPortalAction] = useState(null); // 'move' | 'onsite'
  const [moveFrom, setMoveFrom] = useState(null); // the ticket as it was when Move was opened
  const [onsiteId, setOnsiteId] = useState(''); // the new onsite ticket's id, the same with each try: a lost answer makes no second one
  const [saving, setSaving] = useState(false);

  const [selectedFSE, setSelectedFSE] = useState('');
  const [selectedFSEName, setSelectedFSEName] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [holdReason, setHoldReason] = useState('');
  const [showFSEModal, setShowFSEModal] = useState(false);
  const [showHoldModal, setShowHoldModal] = useState(false);

  // Modal state: { type: 'confirm'|'success', ...props }
  const [modal, setModal] = useState(null);
  const closeModal = () => setModal(null);

  const ticket = getTicket(ticketId);

  // The NetSuite case's messages, as the web ticket's Report panel: concern, contact, updates.
  const msgs = useCaseMessages(ticket?.jtNo);

  if (!ticket) return <View style={styles.center}>{loadingJobs ? <ActivityIndicator size="large" color={colors.primary} /> : <Text style={{ color: colors.text }}>Ticket not found.</Text>}</View>;

  const update = (status, note, extra = {}) => {
    updateTicket(ticketId,
      { status, ...extra },
      { status, note, by: user.name, at: new Date().toISOString() }
    );
  };

  const approve = () => setModal({
    type: 'confirm', variant: 'info',
    title: 'Approve Ticket',
    message: 'Forward this ticket for technical assessment?',
    confirmLabel: 'Approve',
    onConfirm: () => { closeModal(); update('IN_ASSESSMENT', 'Approved by Branch Manager — forwarded for Technical Assessment'); },
  });

  const escalate = () => setModal({
    type: 'confirm', variant: 'warning',
    title: 'Escalate Ticket',
    message: 'Escalate this ticket for onsite service?',
    confirmLabel: 'Escalate',
    onConfirm: () => { closeModal(); update('ESCALATED', 'Escalated for Onsite Service by Branch Manager'); },
  });

  const closeRemote = () => setModal({
    type: 'confirm', variant: 'success',
    title: 'Close Ticket',
    message: 'Resolve via phone/remote support?',
    confirmLabel: 'Close',
    onConfirm: () => { closeModal(); update('CLOSED', 'Closed via Phone/Remote Support by Branch Manager', { closedBy: user.name }); },
  });

  const confirmHold = () => {
    if (!holdReason.trim()) {
      setModal({ type: 'success', variant: 'warning', title: 'Required', message: 'Please enter a reason.' });
      return;
    }
    update('ON_HOLD', `Placed on hold: ${holdReason}`, { onholdReason: holdReason });
    setShowHoldModal(false);
    setHoldReason('');
  };

  // Portal mode: save to the Scheduler. "move" changes the employee and date of a Pending ticket;
  // "onsite" opens the Onsite ticket for a hotline call marked Proceed to Onsite (same NetSuite #).
  const savePortal = async () => {
    setSaving(true);
    try {
      const date = isoOf(scheduledDate);
      if (portalAction === 'onsite') {
        await createTicket({
          id: onsiteId, type: 'onsite', date, branch_id: ticket.branchId, staff_id: selectedFSE, jt_no: ticket.jtNo,
          customer: ticket.customer, location: ticket.clientAddress, machine: ticket.productModel, serial_no: ticket.serialNo,
          status_note: ticket.pendingReason ? `From the call: ${ticket.pendingReason}` : '',
        });
      } else {
        await assignTicket(ticket.id, selectedFSE, date, moveFrom);
      }
      setShowFSEModal(false);
      // Move: the portal can have kept the office's newer employee or date, so the form's are not named.
      setModal({ type: 'success', variant: 'success', title: 'Saved', message: `${portalAction === 'onsite' ? `${selectedFSEName} · ${formatDate(scheduledDate)}` : 'Moved'}. The portal Scheduler shows it now.` });
    } catch (e) {
      setModal({ type: 'success', variant: 'warning', title: 'Not saved', message: e.message });
    } finally {
      setSaving(false);
    }
  };

  const openPortalAction = (action) => {
    setPortalAction(action);
    setOnsiteId(newId());
    setMoveFrom({ staff_id: ticket.job?.staff_id, date: ticket.job?.date, status: ticket.job?.status });
    setSelectedFSE(action === 'move' ? ticket.staffId : '');
    setSelectedFSEName(action === 'move' ? ticket.assignedFSEName : '');
    if (action === 'move' && /^\d{4}-\d{2}-\d{2}$/.test(ticket.scheduledDate || '')) setScheduledDate(new Date(`${ticket.scheduledDate}T00:00:00`));
    setShowFSEModal(true);
  };

  const confirmAssign = () => {
    if (!selectedFSE) {
      setModal({ type: 'success', variant: 'warning', title: 'Required', message: 'Please select an FSE.' });
      return;
    }
    if (PORTAL_URL) { savePortal(); return; }
    const dateStr = formatDate(scheduledDate);
    update('ASSIGNED_FSE',
      `Assigned to ${selectedFSEName} · Scheduled ${dateStr}`,
      { assignedFSE: selectedFSE, assignedFSEName: selectedFSEName, scheduledDate: dateStr }
    );
    setShowFSEModal(false);
  };

  const onDateChange = (event, selected) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (selected) setScheduledDate(selected);
  };

  // Demo mode: the app's own approval flow. Portal mode: the Scheduler's (assign / move, open onsite).
  const demo = !PORTAL_URL;
  const canApprove = demo && ticket.status === 'PENDING_ACCOUNTING';
  const canHold = demo && ['PENDING_ACCOUNTING', 'IN_ASSESSMENT', 'ESCALATED'].includes(ticket.status);
  const canEscalate = demo && ticket.status === 'IN_ASSESSMENT';
  const canCloseRemote = demo && ticket.status === 'IN_ASSESSMENT';
  const canAssign = demo && ticket.status === 'ESCALATED';
  // View Only, or a branch whose tickets they may only see (Users & Permissions): the portal refuses the save too.
  const mayChange = !user?.viewOnly && (!user?.editBranchIds || user.editBranchIds.includes(ticket.branchId));
  const canMove = !demo && mayChange && ticket.status === 'ASSIGNED_FSE' && !ticket.endDate;
  // Only Proceed to Onsite: a web Pending with a reason (#159) also reads Pending but waits, it needs no new ticket.
  const canOpenOnsite = !demo && mayChange && ticket.portalStatus === 'fail' && ['hotline', 'remote'].includes(ticket.jobType);
  const fseOptions = demo ? FSE_LIST : team.staff;

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[statusColorOf(ticket), statusColorOf(ticket) + 'CC']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerRight}>
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>{statusLabelOf(ticket)}</Text>
            </View>
            <TouchableOpacity onPress={() => navigation.popToTop()} style={styles.homeBtn}>
              <Ionicons name="home" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.headerTicketNo}>{ticket.ticketNo}{nsLabel(ticket) ? `\n${nsLabel(ticket)}` : ''}</Text>
        <Text style={styles.headerClient}>{ticket.clientName}</Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <CloseCaseButton ticket={ticket} />

        {/* Portal mode: the whole job ticket, as on the web Scheduler (Edit Job Ticket) */}
        {PORTAL_URL && mayChange && (
          <ActionBtn styles={styles} icon="create-outline" label="Edit ticket" color={colors.manager} outline
            onPress={() => navigation.navigate('CreateTicket', { ticketId: ticket.id })} />
        )}

        {/* Actions Card */}
        {!isDone(ticket.status) && (canApprove || canEscalate || canCloseRemote || canAssign || canHold || canMove || canOpenOnsite) && (
          <AnimatedCard index={0} style={styles.actionsCard}>
            <Text style={styles.actionsTitle}>Available Actions</Text>
            {canOpenOnsite && <ActionBtn styles={styles} icon="car" label="Open onsite ticket for an FSE" color={colors.manager} onPress={() => openPortalAction('onsite')} />}
            {canMove && <ActionBtn styles={styles} icon="swap-horizontal" label="Move or reassign" color={colors.manager} onPress={() => openPortalAction('move')} />}
            {canApprove && <ActionBtn styles={styles} icon="checkmark-circle" label="Approve for Assessment" color={colors.success} onPress={approve} />}
            {canEscalate && <ActionBtn styles={styles} icon="trending-up" label="Escalate to Onsite" color={colors.info} onPress={escalate} />}
            {canCloseRemote && <ActionBtn styles={styles} icon="call" label="Close — Phone/Remote" color={colors.fse} onPress={closeRemote} />}
            {canAssign && <ActionBtn styles={styles} icon="person-add" label="Schedule & Assign FSE" color={colors.manager} onPress={() => setShowFSEModal(true)} />}
            {canHold && <ActionBtn styles={styles} icon="pause-circle" label="Place on Hold" color={colors.warning} outline onPress={() => setShowHoldModal(true)} />}
          </AnimatedCard>
        )}

        <AnimatedCard index={1}>
          <Card styles={styles} icon="person-outline" title="Customer" accent={colors.manager}>
            <Row styles={styles} label="Customer Name" value={ticket.clientName} />
            <Row styles={styles} label="Contact" value={ticket.clientContact} />
            <Row styles={styles} label="Location / Department" value={ticket.clientAddress || 'N/A'} />
            <Row styles={styles} label="Job Type" value={ticket.channel} last />
          </Card>
        </AnimatedCard>

        <AnimatedCard index={2}>
          <Card styles={styles} icon="alert-circle-outline" title="Concern" accent={colors.manager}>
            <View style={[styles.typeTag, { backgroundColor: colors.purpleBg }]}>
              <Text style={[styles.typeTagText, { color: colors.manager }]}>{ticket.concernType}</Text>
            </View>
            <Text style={styles.concernText}>{ticket.clientConcern || ticket.concern}</Text>
            <View style={{ marginTop: spacing.md }}>
              {/* The client's concern took the Scheduler note's place: the note shows here */}
              {!!ticket.clientConcern && !!ticket.concern && <Row styles={styles} label={NOTE_LABEL[ticket.portalStatus] || 'Note'} value={ticket.concern} />}
              <Row styles={styles} label="Machine Model" value={ticket.productModel || 'N/A'} />
              <Row styles={styles} label="Serial Number" value={ticket.serialNo || 'N/A'} last />
            </View>
          </Card>
        </AnimatedCard>

        {msgs && (
          <AnimatedCard index={3}>
            <Card styles={styles} icon="chatbubbles-outline" title={`NetSuite Messages${msgs.messages?.length ? ` (${msgs.messages.length})` : ''}`} accent={colors.manager}>
              <CaseMessageList {...msgs} />
            </Card>
          </AnimatedCard>
        )}

        {ticket.onholdReason && (
          <View style={[styles.banner, { backgroundColor: colors.warningBg }]}>
            <Ionicons name="pause-circle" size={20} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.bannerTitle, { color: colors.warning }]}>On Hold</Text>
              <Text style={styles.bannerText}>{ticket.onholdReason}</Text>
            </View>
          </View>
        )}

        {ticket.assignedFSEName && (
          <AnimatedCard index={3}>
            <Card styles={styles} icon="person-add-outline" title="Assignment" accent={colors.manager}>
              <Row styles={styles} label="Employee" value={ticket.assignedFSEName} />
              <Row styles={styles} label="Date" value={fullDateOf(ticket) || 'TBD'} last />
            </Card>
          </AnimatedCard>
        )}

        <AnimatedCard index={4}>
          <Card styles={styles} icon="time-outline" title="Activity Timeline" accent={colors.manager}>
            {(ticket.history || []).slice().reverse().map((h, i, arr) => (
              <View key={i} style={styles.timelineItem}>
                <View style={styles.timelineLeft}>
                  <View style={[styles.timelineDot, { backgroundColor: getStatusColor(h.status) }]} />
                  {i < arr.length - 1 && <View style={styles.timelineLine} />}
                </View>
                <View style={styles.timelineBody}>
                  <Text style={styles.timelineNote}>{h.note}</Text>
                  <Text style={styles.timelineMeta}>
                    {h.by} · {h.at ? new Date(h.at).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        </AnimatedCard>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ─── Assign FSE Modal ─── */}
      <Modal visible={showFSEModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>
              {demo ? 'Schedule & Assign FSE' : portalAction === 'onsite' ? 'Open onsite ticket' : 'Move or reassign'}
            </Text>

            <Text style={styles.modalLabel}>Select Field Engineer</Text>
            <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled>
            {fseOptions.map(fse => {
              const active = selectedFSE === fse.id;
              const load = demo ? null : dayLoad(team.jobs, fse.id, isoOf(scheduledDate));
              return (
                <TouchableOpacity
                  key={fse.id}
                  style={[styles.fseRow, active && styles.fseRowActive, load?.off && { opacity: 0.55 }]}
                  onPress={() => { setSelectedFSE(fse.id); setSelectedFSEName(fse.name); }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <View style={[styles.fseAvatar, { backgroundColor: active ? colors.manager : colors.border }]}>
                    <Ionicons name="person" size={18} color={active ? '#fff' : colors.textMuted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fseName}>{fse.name}</Text>
                    {load && <Text style={{ fontSize: 12, color: load.free ? colors.success : colors.warning }}>{load.text}</Text>}
                  </View>
                  {active && <Ionicons name="checkmark-circle" size={20} color={colors.manager} />}
                </TouchableOpacity>
              );
            })}
            </ScrollView>

            <Text style={[styles.modalLabel, { marginTop: spacing.lg }]}>Schedule Date</Text>

            {Platform.OS === 'web' ? (
              // The browser's own date field: the picker below renders nothing on web.
              <View style={[styles.datePickerBtn, styles.datePickerLeft]}>
                <Ionicons name="calendar" size={20} color={colors.manager} />
                <WebDateInput label="Schedule Date" value={isoOf(scheduledDate)} min={isoOf(new Date())} style={styles.datePickerValue}
                  onChange={(v) => setScheduledDate(new Date(`${v}T00:00:00`))} />
              </View>
            ) : (
              <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowDatePicker(true)} activeOpacity={0.8}>
                <View style={styles.datePickerLeft}>
                  <Ionicons name="calendar" size={20} color={colors.manager} />
                  <View>
                    <Text style={styles.datePickerValue}>{formatDate(scheduledDate)}</Text>
                    <Text style={styles.datePickerHint}>Tap to change date</Text>
                  </View>
                </View>
                <View style={styles.datePickerChevron}>
                  <Ionicons name="chevron-down" size={18} color={colors.manager} />
                </View>
              </TouchableOpacity>
            )}

            {showDatePicker && (
              <DateTimePicker
                value={scheduledDate}
                mode="date"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                minimumDate={new Date()}
                onChange={onDateChange}
                themeVariant={isDark ? 'dark' : 'light'}
              />
            )}

            {showDatePicker && Platform.OS === 'ios' && (
              <TouchableOpacity style={styles.iosDoneBtn} onPress={() => setShowDatePicker(false)}>
                <Text style={styles.iosDoneBtnText}>Done</Text>
              </TouchableOpacity>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowFSEModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: colors.manager }, saving && { opacity: 0.6 }]} onPress={confirmAssign} disabled={saving}>
                <Ionicons name="checkmark" size={18} color="#fff" />
                <Text style={styles.confirmBtnText}>{saving ? 'Saving…' : 'Assign'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── Hold Modal ─── */}
      <Modal visible={showHoldModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Place on Hold</Text>
            <Text style={styles.modalLabel}>Reason</Text>
            <TextInput
              placeholder="Why is this ticket on hold?"
              placeholderTextColor={colors.textLight}
              value={holdReason}
              onChangeText={setHoldReason}
              multiline
              style={styles.holdInput}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowHoldModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: colors.warning }]} onPress={confirmHold}>
                <Ionicons name="pause" size={18} color="#fff" />
                <Text style={styles.confirmBtnText}>Confirm Hold</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── Confirm / Success modals ─── */}
      {modal?.type === 'confirm' && (
        <ConfirmModal
          visible
          title={modal.title}
          message={modal.message}
          confirmLabel={modal.confirmLabel}
          variant={modal.variant}
          onConfirm={modal.onConfirm}
          onCancel={closeModal}
        />
      )}
      {modal?.type === 'success' && (
        <SuccessModal
          visible
          title={modal.title}
          message={modal.message}
          variant={modal.variant}
          onClose={closeModal}
        />
      )}
    </View>
  );
}

function Card({ styles, icon, title, accent, children }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Ionicons name={icon} size={17} color={accent} />
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Row({ styles, label, value, last }) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function ActionBtn({ styles, icon, label, color, outline, onPress }) {
  return (
    <PressableScale
      style={[
        styles.actionBtn,
        outline ? { backgroundColor: color + '18', borderWidth: 1.5, borderColor: color } : { backgroundColor: color }
      ]}
      onPress={onPress}
    >
      <Ionicons name={icon} size={19} color={outline ? color : '#fff'} />
      <Text style={[styles.actionBtnText, { color: outline ? color : '#fff' }]}>{label}</Text>
    </PressableScale>
  );
}

const makeStyles = (colors, spacing, radius, shadow) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
  header: {
    paddingTop: 54, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xxl, borderBottomRightRadius: radius.xxl,
  },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  backBtn: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.22)', justifyContent: 'center', alignItems: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  homeBtn: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.22)', justifyContent: 'center', alignItems: 'center' },
  headerBadge: { backgroundColor: 'rgba(255,255,255,0.22)', paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full },
  headerBadgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  headerTicketNo: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  headerClient: { color: '#fff', fontSize: 24, fontWeight: '800', marginTop: 2 },
  scroll: { padding: spacing.lg },
  actionsCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadow.sm, gap: spacing.sm },
  actionsTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: spacing.lg },
  actionBtnText: { fontSize: 14, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { fontSize: 13, color: colors.textMuted },
  rowValue: { fontSize: 13, color: colors.text, fontWeight: '600', flex: 1, textAlign: 'right', marginLeft: spacing.md },
  typeTag: { alignSelf: 'flex-start', paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radius.full, marginBottom: spacing.md },
  typeTagText: { fontSize: 12, fontWeight: '700' },
  concernText: { fontSize: 14, color: colors.text, lineHeight: 21 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md },
  bannerTitle: { fontSize: 13, fontWeight: '700' },
  bannerText: { fontSize: 13, color: colors.text, marginTop: 2 },
  timelineItem: { flexDirection: 'row', gap: spacing.md },
  timelineLeft: { alignItems: 'center', width: 12 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, marginTop: 3 },
  timelineLine: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  timelineBody: { flex: 1, paddingBottom: spacing.lg },
  timelineNote: { fontSize: 13, color: colors.text, lineHeight: 19 },
  timelineMeta: { fontSize: 11, color: colors.textLight, marginTop: 3 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, padding: spacing.xl, paddingBottom: 40 },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.lg },
  modalTitle: { fontSize: 19, fontWeight: '800', color: colors.text, marginBottom: spacing.lg },
  modalLabel: { fontSize: 13, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.sm },
  fseRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, marginBottom: spacing.sm },
  fseRowActive: { borderColor: colors.manager, backgroundColor: colors.purpleBg },
  fseAvatar: { width: 40, height: 40, borderRadius: radius.md, justifyContent: 'center', alignItems: 'center' },
  fseName: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  datePickerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surfaceAlt, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.manager, padding: spacing.md, marginBottom: spacing.sm },
  datePickerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  datePickerValue: { fontSize: 16, fontWeight: '700', color: colors.text },
  datePickerHint: { fontSize: 11, color: colors.textLight, marginTop: 2 },
  datePickerChevron: { width: 32, height: 32, borderRadius: radius.sm, backgroundColor: colors.purpleBg, justifyContent: 'center', alignItems: 'center' },
  iosDoneBtn: { alignSelf: 'flex-end', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, marginBottom: spacing.sm },
  iosDoneBtnText: { fontSize: 16, fontWeight: '700', color: colors.manager },
  holdInput: { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, fontSize: 14, color: colors.text, minHeight: 80, textAlignVertical: 'top', marginBottom: spacing.lg },
  modalActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  confirmBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: 14, borderRadius: radius.md },
  confirmBtnText: { fontSize: 15, fontWeight: '700', color: '#fff' },
});
