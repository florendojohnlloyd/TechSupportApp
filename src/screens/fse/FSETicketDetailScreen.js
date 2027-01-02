import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, ActivityIndicator, Platform
} from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { captureLocation as captureLocationWith, within } from '../../utils/location';
import { backupPartsOf, startFields } from '../../utils/reports';
import { useAuth } from '../../context/AuthContext';
import { useTickets } from '../../context/TicketContext';
import { useTheme } from '../../context/ThemeContext';
import { getStatusColor, getStatusBg, getStatusLabel, isDone, nsLabel, statusColorOf, statusLabelOf, fullDateOf, NOTE_LABEL } from '../../utils/ticketUtils';
import { AnimatedCard, PressableScale, ConfirmModal, SuccessModal } from '../../components/Animated';
import CloseCaseButton from '../../components/CloseCaseButton';
import CaseMessageList, { useCaseMessages } from '../../components/CaseMessages';
import PartsRequestSheet from '../../components/PartsRequestSheet';
import BudgetRequestSheet from '../../components/BudgetRequestSheet';
import ArrivalSheet from '../../components/ArrivalSheet';
import ServiceFindingsModal from '../../components/ServiceFindingsModal';
import ServiceSummarySheet from '../../components/ServiceSummarySheet';
import Sr2Card from '../../components/Sr2Card';

export default function FSETicketDetailScreen({ route, navigation }) {
  const { colors, spacing, radius, shadow, isDark } = useTheme();
  const ACCENT = colors.fse;
  const styles = React.useMemo(() => makeStyles(colors, spacing, radius, shadow), [colors]);

  const { ticketId } = route.params;
  const { user } = useAuth();
  const { getTicket, updateTicket, addPartsRequest, addBudgetRequest, loadingJobs, refreshJobs } = useTickets();

  // Service state
  const [pendingReason, setPendingReason] = useState('');
  const [locating, setLocating] = useState(false);
  const [starting, setStarting] = useState(false);

  // Unified modal state
  const [modal, setModal] = useState(null);
  const closeModal = () => setModal(null);

  // Parts & Budget sheet state
  const [showPartsModal, setShowPartsModal] = useState(false);
  const [showBudgetModal, setShowBudgetModal] = useState(false);

  // Service fee flow (triggered after arrival — no signature here anymore)
  const [showArrival, setShowArrival] = useState(false);
  const [pendingArrivalData, setPendingArrivalData] = useState(null);

  // Service findings modal (shown before Mark as Done)
  const [showFindings, setShowFindings] = useState(false);
  const [pendingCloseLocation, setPendingCloseLocation] = useState('');

  // Summary sheet
  const [showSummary, setShowSummary] = useState(false);

  const ticket = getTicket(ticketId);
  const msgs = useCaseMessages(ticket?.jtNo);

  // The browser's Back with one of these open closes it, as a phone's does, and what is typed in it stays; not the ticket.
  const closeFindings = () => { setShowFindings(false); setPendingCloseLocation(''); };
  usePreventRemove(!!ticket && (showFindings || showPartsModal || showBudgetModal), () => { closeFindings(); setShowPartsModal(false); setShowBudgetModal(false); });

  if (!ticket) return <View style={styles.center}>{loadingJobs ? <ActivityIndicator size="large" color={colors.primary} /> : <Text style={{ color: colors.text, textAlign: 'center', padding: 24 }}>This ticket is no longer on your list. Please call the office.</Text>}</View>;

  const update = (status, note, extra = {}) => {
    updateTicket(ticketId, { status, ...extra },
      { status, note, by: user.name, at: new Date().toISOString() });
  };

  // ─── Location helper (time limits and fallbacks: src/utils/location.js) ───
  const captureLocation = () => captureLocationWith(Location, Platform.OS === 'web');

  // ─── Service Actions ────────────────────────────────────────
  const handleStartOnsite = () => {
    setModal({
      type: 'confirm', variant: 'info',
      title: 'Start Onsite',
      message: 'Begin onsite service for this ticket?',
      confirmLabel: 'Start',
      onConfirm: async () => {
        closeModal();
        // The list can be hours old: a companion may have started, arrived or finished since, and a start would undo
        // that. Without signal, or when it takes too long, Start goes on with what is on screen.
        setStarting(true);
        const wait = {}; // `over`: a list that comes later is from before this start, so it is not shown (loadJobs)
        const list = await within(Promise.resolve(refreshJobs?.(wait)), 8000).catch(() => { wait.over = true; return null; });
        setStarting(false);
        const now = list?.find(t => t.id === ticketId);
        if (list && !now) return; // no longer on the list: the screen says so
        if (now && now.status !== ticket.status) {
          setModal({ type: 'success', variant: 'info', title: 'Ticket changed', message: 'Someone already updated this ticket. It now shows the current step.' });
          return;
        }
        update('ONSITE', `${user.name} started onsite service`, startFields(now || ticket));
      },
    });
  };

  const handleMarkOngoing = async () => {
    setLocating(true);
    const locationStr = await captureLocation();
    setLocating(false);
    setModal({
      type: 'confirm', variant: 'info',
      title: 'Mark as Ongoing',
      message: `Location: ${locationStr}\n\nUpdate status to ongoing for client?`,
      confirmLabel: 'Confirm',
      onConfirm: () => {
        closeModal();
        update('ONSITE', `${user.name} marked service as ongoing`, {
          ongoingLocation: locationStr,
          ongoingAt: new Date().toISOString(),
        });
      },
    });
  };

  const handleArrival = async () => {
    setLocating(true);
    const locationStr = await captureLocation();
    setLocating(false);
    setModal({
      type: 'confirm', variant: 'info',
      title: 'On Arrival to Client',
      message: `Location: ${locationStr}\n\nMark arrival at client site?`,
      confirmLabel: 'Confirm',
      onConfirm: () => {
        closeModal();
        // Store location, then the arrival note + client signature
        setPendingArrivalData({ locationStr });
        setShowArrival(true);
      },
    });
  };

  const handleArrivalConfirm = ({ serviceFee, feeType, arrivalNote, arrivalSignature }) => {
    setShowArrival(false);
    if (!pendingArrivalData) return;
    const { locationStr } = pendingArrivalData;
    setPendingArrivalData(null);
    update('ONSITE', `${user.name} arrived at client site`, {
      arrivalLocation: locationStr,
      arrivalAt: new Date().toISOString(),
      serviceFee,
      feeType,
      arrivalNote,
      arrivalSignature,
    });
  };

  // Step 1: tap "Mark as Service Done" → capture location
  const handleServiceDone = async () => {
    setLocating(true);
    const locationStr = await captureLocation();
    setLocating(false);
    // Store location, open findings modal
    setPendingCloseLocation(locationStr);
    setShowFindings(true);
  };

  // Step 2: findings modal confirmed → close ticket, open summary
  const handleFindingsConfirm = ({ diagnosticDone, serviceFindings, recommendation }) => {
    setShowFindings(false);
    update('CLOSED', `Service completed. Action: ${serviceFindings}`, {
      closedBy: user.name,
      diagnosticDone,
      serviceFindings,
      recommendation,
      closedLocation: pendingCloseLocation,
      closedAt: new Date().toISOString(),
    });
    setPendingCloseLocation('');
    // Open summary so FSE can review and client can sign
    setTimeout(() => setShowSummary(true), 400);
  };

  const handleServicePending = () => {
    if (!pendingReason.trim()) {
      setModal({ type: 'success', variant: 'warning', title: 'Required', message: 'Please describe why service is pending.' });
      return;
    }
    update('SERVICE_PENDING', `Service pending: ${pendingReason}`, { pendingReason });
    setPendingReason('');
  };

  const backupParts = backupPartsOf(ticket);
  const isAssigned = ticket.status === 'ASSIGNED_FSE';
  const isOnsite = ticket.status === 'ONSITE';
  const isPending = ticket.status === 'SERVICE_PENDING';
  const isClosed = isDone(ticket.status);
  const canRequest = isOnsite || isPending;
  const signed = !!(ticket.signedAt || ticket.signatureUri); // what the client signed stays as it was (the portal keeps it too)

  // ─── Service phase (drives sequential buttons) ───────────────
  // Phone support skips all onsite steps → goes directly to done
  const isPhoneSupport = ticket.serviceType === 'phone_support'
    || (!ticket.serviceType && ticket.portalStatus === 'support'); // a call assigned to them

  // ASSIGNED → start | onsite w/o ongoing → ongoing | ongoing w/o arrival → arrival | arrival → done
  let phase = null;
  if (isPhoneSupport && (isAssigned || isOnsite)) phase = 'done';  // skip all onsite steps
  else if (isAssigned) phase = 'start';
  else if (isOnsite && !ticket.ongoingAt) phase = 'ongoing';
  else if (isOnsite && ticket.ongoingAt && !ticket.arrivalAt) phase = 'arrival';
  else if (isOnsite && ticket.arrivalAt) phase = 'done';
  else if (isPending) phase = 'done';

  const STEPS = isPhoneSupport
    ? [
        { key: 'done', label: 'Phone Support', done: isClosed },
      ]
    : [
        { key: 'start',   label: 'Start Onsite', done: isOnsite || isPending || isClosed },
        { key: 'ongoing', label: 'Ongoing',       done: !!ticket.ongoingAt },
        { key: 'arrival', label: 'Arrival',       done: !!ticket.arrivalAt },
        { key: 'done',    label: 'Done',           done: isClosed },
      ];

  const gradFor = (c) => [c, c];

  return (
    <View style={styles.container}>
      {/* Header */}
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
        <View style={styles.priorityBadge}>
          <Text style={styles.priorityBadgeText}>
            {ticket.concernType?.toUpperCase() || 'FIELD SERVICE'}
          </Text>
        </View>
        <Text style={styles.headerClient}>{ticket.clientName}</Text>
        <Text style={styles.headerTicketNo}>{ticket.ticketNo}{nsLabel(ticket) ? `\n${nsLabel(ticket)}` : ''}</Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <CloseCaseButton ticket={ticket} />

        {/* Scheduled Visit Banner */}
        {ticket.scheduledDate && !isClosed && (
          <AnimatedCard index={0} style={styles.scheduleBanner}>
            <Ionicons name="calendar" size={20} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.scheduleBannerTitle}>Scheduled Visit</Text>
              <Text style={styles.scheduleBannerDate}>{fullDateOf(ticket)}</Text>
            </View>
          </AnimatedCard>
        )}

        {/* ── Service Actions ── */}
        {!isClosed && (
          <AnimatedCard index={1} style={styles.actionsCard}>
            <Text style={styles.actionsTitle}>Service Actions</Text>

            {/* Step progress */}
            <View style={styles.stepper}>
              {STEPS.map((s, i) => {
                const active = s.key === phase;
                return (
                  <React.Fragment key={s.key}>
                    <View style={styles.stepItem}>
                      <View style={[
                        styles.stepDot,
                        s.done && { backgroundColor: colors.success, borderColor: colors.success },
                        active && !s.done && { borderColor: ACCENT, backgroundColor: colors.surface },
                      ]}>
                        {s.done
                          ? <Ionicons name="checkmark" size={12} color="#fff" />
                          : <Text style={[styles.stepNum, active && { color: ACCENT }]}>{i + 1}</Text>}
                      </View>
                      <Text style={[styles.stepLabel, (active || s.done) && { color: colors.text, fontWeight: '700' }]}>{s.label}</Text>
                    </View>
                    {i < STEPS.length - 1 && <View style={[styles.stepLine, s.done && { backgroundColor: colors.success }]} />}
                  </React.Fragment>
                );
              })}
            </View>

            {/* Sequential primary action — one at a time */}
            {phase === 'start' && (
              ticket.checklistDone ? (
                <ActionBtn
                  styles={styles} colors={colors}
                  icon={starting ? 'hourglass' : 'car'}
                  label={starting ? 'Starting...' : 'Start Onsite Service'}
                  color={colors.info}
                  onPress={handleStartOnsite}
                  disabled={starting}
                />
              ) : (
                <View style={styles.lockedBtn}>
                  <Ionicons name="lock-closed" size={16} color={colors.textMuted} />
                  <Text style={styles.lockedBtnText}>Complete checklist first to unlock</Text>
                  <Text style={styles.lockedBtnSub}>Go back to Home → tap ticket → Start Ticket</Text>
                </View>
              )
            )}

            {phase === 'ongoing' && (
              <ActionBtn
                styles={styles} colors={colors}
                icon={locating ? 'hourglass' : 'refresh-circle'}
                label={locating ? 'Getting location...' : 'Mark as Ongoing to Client'}
                color={colors.primary}
                disabled={locating}
                onPress={handleMarkOngoing}
              />
            )}

            {phase === 'arrival' && (
              <ActionBtn
                styles={styles} colors={colors}
                icon={locating ? 'hourglass' : 'location'}
                label={locating ? 'Getting location...' : 'On Arrival to Client'}
                color={colors.info}
                disabled={locating}
                onPress={handleArrival}
              />
            )}

            {phase === 'done' && (
              <>
                <ActionBtn
                  styles={styles} colors={colors}
                  icon={locating ? 'hourglass' : 'checkmark-circle'}
                  label={locating ? 'Getting location...' : 'Mark as Service Done'}
                  color={colors.success}
                  disabled={locating}
                  onPress={handleServiceDone}
                />

                <View style={styles.divider}><Text style={styles.dividerText}>OR</Text></View>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>
                    <Ionicons name="warning-outline" size={14} color={colors.warning} /> Reason for Pending
                  </Text>
                  <TextInput
                    placeholder="Why can't it be completed today?"
                    placeholderTextColor={colors.textLight}
                    value={pendingReason}
                    onChangeText={setPendingReason}
                    multiline
                    style={styles.textarea}
                  />
                </View>
                <ActionBtn
                  styles={styles} colors={colors}
                  icon="hourglass"
                  label="Mark as Service Pending"
                  color={colors.warning}
                  outline
                  onPress={handleServicePending}
                />
              </>
            )}
          </AnimatedCard>
        )}

        {/* ── Field Requisitions (only when Onsite or Pending) ── */}
        {canRequest && (
          <>
            <View style={styles.reqSectionRow}>
              <Text style={styles.reqSectionTitle}>Field Requisitions</Text>
              <View style={styles.fastPill}><Text style={styles.fastPillText}>Fast Dispatch</Text></View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.reqCardsRow}
              style={{ marginBottom: spacing.md }}
            >
              {/* Parts card */}
              <PressableScale style={[styles.reqCard, { borderColor: 'rgba(59,130,246,0.4)' }]} onPress={() => setShowPartsModal(true)}>
                <View style={styles.reqCardTop}>
                  <View style={[styles.reqCardIcon, { backgroundColor: colors.infoBg }]}>
                    <Ionicons name="cube" size={20} color={colors.info} />
                  </View>
                  <Text style={[styles.reqTagText, { color: colors.info }]}>DIRECT DELIVERY</Text>
                </View>
                <Text style={styles.reqCardTitle}>Requisition of Parts</Text>
                <Text style={styles.reqCardDesc}>Order sensors, seals, valves & equipment to job site</Text>
                <View style={[styles.reqCardBtn, { backgroundColor: colors.infoBg, borderColor: 'rgba(59,130,246,0.3)' }]}>
                  <Text style={[styles.reqCardBtnText, { color: colors.info }]}>
                    + Request Parts{ticket.partsRequests?.length > 0 ? ` (${ticket.partsRequests.length})` : ''}
                  </Text>
                </View>
              </PressableScale>

              {/* Budget card */}
              <PressableScale style={[styles.reqCard, { borderColor: 'rgba(16,185,129,0.4)' }]} onPress={() => setShowBudgetModal(true)}>
                <View style={styles.reqCardTop}>
                  <View style={[styles.reqCardIcon, { backgroundColor: colors.successBg }]}>
                    <Ionicons name="cash" size={20} color={colors.success} />
                  </View>
                  <Text style={[styles.reqTagText, { color: colors.success }]}>MANAGER APPROVAL</Text>
                </View>
                <Text style={styles.reqCardTitle}>Requisition of Budget</Text>
                <Text style={styles.reqCardDesc}>Request emergency funds, local hardware buys & tolls</Text>
                <View style={[styles.reqCardBtn, { backgroundColor: colors.successBg, borderColor: 'rgba(16,185,129,0.3)' }]}>
                  <Text style={[styles.reqCardBtnText, { color: colors.success }]}>
                    + Request Budget{ticket.budgetRequests?.length > 0 ? ` (${ticket.budgetRequests.length})` : ''}
                  </Text>
                </View>
              </PressableScale>
            </ScrollView>
          </>
        )}

        {/* ── Parts Requests List — backup + requisitioned unified ── */}
        {((ticket.partsRequests?.length > 0) || (backupParts.length > 0)) && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="construct-outline" size={17} color={colors.warning} />
              <Text style={styles.cardTitle}>Parts Requests</Text>
            </View>

            <Text style={[styles.reqHint, { color: colors.textMuted, marginBottom: 6 }]}>
              {signed ? 'The client signed this report, so the parts used can no longer change.' : 'Tap ☐ to mark parts actually used on-site'}
            </Text>

            {/* Backup parts — same row style as requisitioned, PENDING pill */}
            {backupParts.map((p, bi) => {
              const isLastBackup = bi === backupParts.length - 1;
              const hasReqs = ticket.partsRequests?.length > 0;
              return (
                <View
                  key={p.code}
                  style={[
                    styles.reqItem,
                    (!isLastBackup || hasReqs) && styles.reqItemBorder,
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <TouchableOpacity
                      style={styles.reqPartCheckRow}
                      activeOpacity={0.7}
                      disabled={signed}
                      onPress={() => {
                        const updated = ticket.backupParts.map(bp =>
                          bp.code === p.code ? { ...bp, usedOnSite: !bp.usedOnSite, changedAt: new Date().toISOString() } : bp
                        );
                        updateTicket(ticketId, { backupParts: updated }, null);
                      }}
                    >
                      <View style={[
                        styles.reqCheckBox,
                        { borderColor: p.usedOnSite ? colors.success : colors.border },
                        p.usedOnSite && { backgroundColor: colors.success },
                      ]}>
                        {p.usedOnSite && <Ionicons name="checkmark" size={11} color="#fff" />}
                      </View>
                      <Text style={[styles.reqPartRow, p.usedOnSite && { color: colors.success }]}>
                        <Text style={styles.reqPartCode}>{p.name}</Text>
                        {'  '}<Text style={{ fontSize: 11, fontWeight: '400', color: colors.textMuted }}>{p.code}</Text>
                        {p.usedOnSite ? '  ✓ used' : ''}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={[styles.reqStatusPill, { backgroundColor: colors.warningBg }]}>
                    <Text style={[styles.reqStatusText, { color: colors.warning }]}>PENDING</Text>
                  </View>
                </View>
              );
            })}

            {/* Requisitioned parts — each part as its own row with PENDING pill */}
            {(ticket.partsRequests?.length > 0) && (
              <>{ticket.partsRequests.map((req, ri) =>
                  req.parts.map((p, pi) => {
                    const isLast = ri === ticket.partsRequests.length - 1 && pi === req.parts.length - 1;
                    return (
                    <View key={`${req.id}-${p.code}`} style={[styles.reqItem, !isLast && styles.reqItemBorder]}>
                      <View style={{ flex: 1 }}>
                        <TouchableOpacity
                          style={styles.reqPartCheckRow}
                          activeOpacity={0.7}
                          disabled={signed}
                          onPress={() => {
                            const updatedReqs = ticket.partsRequests.map(r => {
                              if (r.id !== req.id) return r;
                              return {
                                ...r,
                                parts: r.parts.map(pt =>
                                  pt.code === p.code ? { ...pt, usedOnSite: !pt.usedOnSite, changedAt: new Date().toISOString() } : pt
                                ),
                              };
                            });
                            updateTicket(ticketId, { partsRequests: updatedReqs }, null);
                          }}
                        >
                          <View style={[
                            styles.reqCheckBox,
                            { borderColor: p.usedOnSite ? colors.success : colors.border },
                            p.usedOnSite && { backgroundColor: colors.success },
                          ]}>
                            {p.usedOnSite && <Ionicons name="checkmark" size={11} color="#fff" />}
                          </View>
                          <Text style={[styles.reqPartRow, p.usedOnSite && { color: colors.success }]}>
                            <Text style={styles.reqPartCode}>{p.name}</Text>
                            {' '}× {p.qty}
                            {p.usedOnSite ? '  ✓ used' : ''}
                          </Text>
                        </TouchableOpacity>
                        <Text style={styles.reqMeta}>
                          {req.requestedBy} · {new Date(req.requestedAt).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </Text>
                      </View>
                      <View style={[styles.reqStatusPill, { backgroundColor: colors.warningBg }]}>
                        <Text style={[styles.reqStatusText, { color: colors.warning }]}>PENDING</Text>
                      </View>
                    </View>
                    );
                  })
                )}
              </>
            )}
          </View>
        )}

        {/* ── SR 2: final prices and pictures, from the arrival on ── */}
        {(!!ticket.arrivalAt || isPending || isClosed) && <Sr2Card ticket={ticket} />}

        {/* ── Budget Requests List ── */}
        {(ticket.budgetRequests?.length > 0) && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="cash-outline" size={17} color={colors.info} />
              <Text style={styles.cardTitle}>Budget Requests</Text>
            </View>
            {ticket.budgetRequests.map((req, i) => (
              <View key={req.id} style={[styles.reqItem, i < ticket.budgetRequests.length - 1 && styles.reqItemBorder]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reqAmount}>₱ {parseFloat(req.amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.reqPartRow}><Text style={{ color: colors.textMuted }}>Officer: </Text>{req.requestingOfficer}</Text>
                  <Text style={styles.reqPartRow}><Text style={{ color: colors.textMuted }}>Client: </Text>{req.clientName}</Text>
                  <Text style={styles.reqPartRow}><Text style={{ color: colors.textMuted }}>Purpose: </Text>{req.purpose}</Text>
                  <Text style={styles.reqMeta}>
                    {req.requestedBy} · {new Date(req.requestedAt).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
                <View style={[styles.reqStatusPill, { backgroundColor: colors.infoBg }]}>
                  <Text style={[styles.reqStatusText, { color: colors.info }]}>{req.status}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* ── Site & Contact Information ── */}
        <Card styles={styles} colors={colors} icon="business-outline" title="Site & Contact Information" accent={ACCENT}>
          <Row styles={styles} label="Customer Name" value={ticket.clientName} />
          {ticket.contactPerson && <Row styles={styles} label="Contact Person" value={ticket.contactPerson} />}
          <Row styles={styles} label="Phone" value={ticket.clientContact} />
          <Row styles={styles} label="Location / Department" value={ticket.clientAddress || 'N/A'} last />
        </Card>

        {/* ── Equipment ── */}
        <Card styles={styles} colors={colors} icon="hardware-chip-outline" title="Equipment" accent={ACCENT}>
          <Row styles={styles} label="Machine Model" value={ticket.productModel || 'N/A'} />
          <Row styles={styles} label="Serial Number" value={ticket.serialNo || 'N/A'} last />
        </Card>

        {/* ── Concern ── */}
        <Card styles={styles} colors={colors} icon="alert-circle-outline" title="Concern" accent={ACCENT}>
          <View style={[styles.typeTag, { backgroundColor: colors.successBg }]}>
            <Text style={[styles.typeTagText, { color: ACCENT }]}>{ticket.concernType}</Text>
          </View>
          <Text style={styles.concernDesc}>{ticket.clientConcern || ticket.concern}</Text>
          {/* The client's concern took the Scheduler note's place: the note shows below it (a Pending reason has its banner) */}
          {!!ticket.clientConcern && !!ticket.concern && ticket.concern !== ticket.pendingReason && (
            <Row styles={styles} label={NOTE_LABEL[ticket.portalStatus] || 'Note'} value={ticket.concern} last />
          )}
        </Card>

        {/* ── NetSuite Messages (the web ticket's Report panel; the portal lets a technician read their own tickets') ── */}
        {msgs && (
          <Card styles={styles} colors={colors} icon="chatbubbles-outline" title={`NetSuite Messages${msgs.messages?.length ? ` (${msgs.messages.length})` : ''}`} accent={ACCENT}>
            <CaseMessageList {...msgs} />
          </Card>
        )}

        {/* ── Banners ── */}
        {ticket.ongoingLocation && (
          <InfoBanner styles={styles} icon="navigate" color={colors.primary} bg={colors.primaryLight} title="Ongoing at Location" text={ticket.ongoingLocation} />
        )}
        {ticket.arrivalLocation && (
          <InfoBanner styles={styles} icon="location" color={colors.info} bg={colors.infoBg} title="Arrived at Location" text={ticket.arrivalLocation} />
        )}
        {ticket.pendingReason && (
          <InfoBanner styles={styles} icon="warning" color={colors.warning} bg={colors.warningBg} title="Pending Reason" text={ticket.pendingReason} />
        )}
        {isClosed && ticket.serviceFindings && (
          <InfoBanner styles={styles} icon="checkmark-circle" color={colors.success} bg={colors.successBg} title="Service Findings" text={ticket.serviceFindings} />
        )}
        {isClosed && ticket.closedLocation && (
          <InfoBanner styles={styles} icon="location" color={colors.info} bg={colors.infoBg} title="Closed at Location" text={ticket.closedLocation} />
        )}
        {isClosed && (
          <PressableScale
            style={[styles.summaryBtn, { backgroundColor: 'rgba(59,130,246,0.12)', borderColor: 'rgba(59,130,246,0.35)' }]}
            onPress={() => setShowSummary(true)}
          >
            <Ionicons name="document-text-outline" size={18} color={colors.info} />
            <Text style={[styles.summaryBtnText, { color: colors.info }]}>View & Print Service Report</Text>
          </PressableScale>
        )}

        {/* ── Activity Timeline ── */}
        <Card styles={styles} colors={colors} icon="time-outline" title="Activity Timeline" accent={ACCENT}>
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

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ─── Parts Request Sheet ─── */}
      <PartsRequestSheet
        visible={showPartsModal}
        ticket={ticket}
        onClose={() => setShowPartsModal(false)}
      />

      {/* ─── Budget Request Sheet ─── */}
      <BudgetRequestSheet
        visible={showBudgetModal}
        ticket={ticket}
        onClose={() => setShowBudgetModal(false)}
      />

      {/* ─── After arrival: note + the client's signature ─── */}
      <ArrivalSheet
        visible={showArrival}
        onConfirm={handleArrivalConfirm}
        onCancel={() => { setShowArrival(false); setPendingArrivalData(null); }}
      />

      {/* ─── Service Findings form (shown before Mark as Done) ─── */}
      <ServiceFindingsModal
        key={ticketId} // a kept draft (back / Escape) must not show on another job
        visible={showFindings}
        onConfirm={handleFindingsConfirm}
        onCancel={closeFindings}
      />

      {/* ─── Service Summary Sheet (shown after Mark as Done) ─── */}
      <ServiceSummarySheet
        visible={showSummary}
        ticket={ticket}
        onClose={() => setShowSummary(false)}
      />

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

// ─── Helper Components (theme passed via props) ──────────────
function Card({ styles, colors, icon, title, accent, children }) {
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

function ActionBtn({ styles, colors, icon, label, color, outline, disabled, onPress }) {
  return (
    <PressableScale
      style={[
        styles.actionBtn,
        outline ? { backgroundColor: color + '18', borderWidth: 1.5, borderColor: color } : { backgroundColor: color },
        disabled && { opacity: 0.6 },
      ]}
      onPress={onPress}
      disabled={disabled}
    >
      {disabled
        ? <ActivityIndicator size="small" color={outline ? color : '#fff'} />
        : <Ionicons name={icon} size={19} color={outline ? color : '#fff'} />
      }
      <Text style={[styles.actionBtnText, { color: outline ? color : '#fff' }]}>{label}</Text>
    </PressableScale>
  );
}

function InfoBanner({ styles, icon, color, bg, title, text }) {
  return (
    <View style={[styles.banner, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={20} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.bannerTitle, { color }]}>{title}</Text>
        <Text style={styles.bannerText}>{text}</Text>
      </View>
    </View>
  );
}

function BudgetField({ styles, colors, label, icon, value, onChangeText, placeholder, multiline, keyboardType }) {
  return (
    <View style={styles.budgetField}>
      <Text style={styles.budgetLabel}>
        <Ionicons name={icon} size={13} color={colors.textMuted} /> {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textLight}
        multiline={multiline}
        keyboardType={keyboardType || 'default'}
        style={[styles.budgetInput, multiline && { minHeight: 70, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────
const makeStyles = (colors, spacing, radius, shadow) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
  header: {
    paddingTop: 54, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xxl, borderBottomRightRadius: radius.xxl,
  },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  backBtn: {
    width: 42, height: 42, borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.22)', justifyContent: 'center', alignItems: 'center',
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  homeBtn: {
    width: 42, height: 42, borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.22)', justifyContent: 'center', alignItems: 'center',
  },
  headerBadge: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full,
  },
  headerBadgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  headerTicketNo: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600', marginTop: 2, letterSpacing: 0.3 },
  headerClient: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 4 },
  priorityBadge: {
    alignSelf: 'flex-start', backgroundColor: 'rgba(245,158,11,0.2)',
    borderWidth: 1, borderColor: 'rgba(245,158,11,0.4)',
    borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 4,
  },
  priorityBadgeText: { color: '#FBBF24', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },

  reqSectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  reqSectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  fastPill: { backgroundColor: colors.surfaceAlt, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 3 },
  fastPillText: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  reqCardsRow: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: 2, paddingBottom: 2 },
  reqCard: { width: 200, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1 },
  reqCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  reqCardIcon: { width: 38, height: 38, borderRadius: radius.md, justifyContent: 'center', alignItems: 'center' },
  reqTagText: { fontSize: 8.5, fontWeight: '800', letterSpacing: 0.4 },
  reqCardTitle: { fontSize: 14, fontWeight: '800', color: colors.text, marginBottom: 3 },
  reqCardDesc: { fontSize: 11, color: colors.textMuted, lineHeight: 15, marginBottom: spacing.md },
  reqCardBtn: { borderRadius: radius.md, borderWidth: 1, paddingVertical: 9, alignItems: 'center' },
  reqCardBtnText: { fontSize: 12, fontWeight: '700' },
  scroll: { padding: spacing.lg },

  scheduleBanner: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.primaryLight, borderRadius: radius.lg,
    padding: spacing.lg, marginBottom: spacing.md,
    borderLeftWidth: 4, borderLeftColor: colors.primary,
  },
  scheduleBannerTitle: { fontSize: 13, fontWeight: '700', color: colors.primary },
  scheduleBannerDate: { fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 2 },

  actionsCard: {
    backgroundColor: colors.surface, borderRadius: radius.lg,
    padding: spacing.lg, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border, ...shadow.sm, gap: spacing.sm,
  },
  actionsTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },

  // Stepper
  stepper: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  stepItem: { alignItems: 'center', width: 58 },
  stepDot: {
    width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surfaceAlt, justifyContent: 'center', alignItems: 'center',
  },
  stepNum: { fontSize: 12, fontWeight: '800', color: colors.textLight },
  stepLabel: { fontSize: 10, color: colors.textLight, marginTop: 4, fontWeight: '600' },
  stepLine: { flex: 1, height: 2, backgroundColor: colors.border, marginBottom: 18 },

  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  textarea: {
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, fontSize: 14, color: colors.text,
    minHeight: 72, textAlignVertical: 'top',
  },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, borderRadius: radius.md, paddingVertical: 14,
  },
  actionBtnText: { fontSize: 14, fontWeight: '700' },
  lockedBtn: {
    alignItems: 'center', justifyContent: 'center', gap: 6,
    borderRadius: radius.md, paddingVertical: 16,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1.5, borderColor: colors.border,
    borderStyle: 'dashed',
  },
  lockedBtnText: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  lockedBtnSub: { fontSize: 11, color: colors.textLight, textAlign: 'center' },
  divider: { alignItems: 'center', marginVertical: spacing.xs },
  dividerText: { fontSize: 11, fontWeight: '700', color: colors.textLight, letterSpacing: 1 },

  requestsRow: { gap: spacing.sm, marginBottom: spacing.md },
  requestBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: radius.lg,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border, ...shadow.sm,
  },
  requestBtnIcon: { width: 44, height: 44, borderRadius: radius.md, justifyContent: 'center', alignItems: 'center' },
  requestBtnLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  requestCount: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.warning, justifyContent: 'center', alignItems: 'center' },
  requestCountText: { color: '#fff', fontSize: 11, fontWeight: '800' },

  reqItem: { paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  reqItemBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  reqHint: { fontSize: 11, marginBottom: 10, fontStyle: 'italic' },
  reqPartCheckRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  reqCheckBox: { width: 20, height: 20, borderRadius: 5, borderWidth: 2, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  reqPartRow: { fontSize: 13, color: colors.text, flex: 1 },
  reqPartCode: { fontWeight: '700', color: colors.text },
  reqReason: { fontSize: 12, color: colors.textMuted, fontStyle: 'italic', marginTop: 4 },
  reqMeta: { fontSize: 11, color: colors.textLight, marginTop: 4 },
  reqAmount: { fontSize: 18, fontWeight: '800', color: colors.info, marginBottom: 6 },
  reqStatusPill: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, alignSelf: 'flex-start' },
  reqStatusText: { fontSize: 10, fontWeight: '800' },

  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg,
    padding: spacing.lg, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border, ...shadow.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { fontSize: 13, color: colors.textMuted },
  rowValue: { fontSize: 13, color: colors.text, fontWeight: '600', flex: 1, textAlign: 'right', marginLeft: spacing.md },
  typeTag: { alignSelf: 'flex-start', paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radius.full, marginBottom: spacing.md },
  typeTagText: { fontSize: 12, fontWeight: '700' },
  concernDesc: { fontSize: 14, color: colors.text, lineHeight: 21 },
  banner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md,
    borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md,
  },
  bannerTitle: { fontSize: 13, fontWeight: '700', marginBottom: 2 },
  bannerText: { fontSize: 13, color: colors.text, lineHeight: 19 },

  summaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, borderRadius: radius.lg, paddingVertical: 15,
    borderWidth: 1.5, marginBottom: spacing.md,
  },
  summaryBtnText: { fontSize: 14, fontWeight: '700' },

  timelineItem: { flexDirection: 'row', gap: spacing.md },
  timelineLeft: { alignItems: 'center', width: 12 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, marginTop: 3 },
  timelineLine: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  timelineBody: { flex: 1, paddingBottom: spacing.lg },
  timelineNote: { fontSize: 13, color: colors.text, lineHeight: 19 },
  timelineMeta: { fontSize: 11, color: colors.textLight, marginTop: 3 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl,
    padding: spacing.xl, paddingBottom: 36, maxHeight: '90%',
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.lg },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.md, marginBottom: spacing.md,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: colors.text },
  partsList: { maxHeight: 300 },
  partRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  partRowSelected: { backgroundColor: colors.warningBg + '66' },
  partCheck: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
  partCode: { fontSize: 13, fontWeight: '700', color: colors.text },
  partName: { fontSize: 13, color: colors.textMuted },
  partCategory: { fontSize: 11, color: colors.textLight },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.warningBg, justifyContent: 'center', alignItems: 'center' },
  qtyText: { fontSize: 14, fontWeight: '700', color: colors.text, minWidth: 20, textAlign: 'center' },
  selectedSummary: { backgroundColor: colors.warningBg, borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm, alignItems: 'center' },
  selectedSummaryText: { fontSize: 13, fontWeight: '700', color: colors.warning },
  reasonInput: {
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, fontSize: 14, color: colors.text, marginTop: spacing.md,
  },
  modalActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  cancelBtn: {
    flex: 1, paddingVertical: 14, borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt, alignItems: 'center',
    borderWidth: 1, borderColor: colors.border,
  },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  submitBtn: {
    flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    paddingVertical: 14, borderRadius: radius.md,
  },
  submitBtnText: { fontSize: 15, fontWeight: '700', color: '#fff' },

  budgetField: { marginBottom: spacing.md },
  budgetLabel: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6 },
  budgetInput: {
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15, color: colors.text,
  },
});
