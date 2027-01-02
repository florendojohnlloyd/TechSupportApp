import React, { useState, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Image, ActivityIndicator, RefreshControl, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useTickets } from '../../context/TicketContext';
import { useTheme } from '../../context/ThemeContext';
import PortalHomeLink from '../../components/PortalHomeLink';
import OfflineBar from '../../components/OfflineBar';
import { getStatusColor, getStatusLabel, isDone, dayOf, fullDateOf, isoDay, daysOf, isAbsence, isCalledOff, statusLabelOf, statusColorOf, statusBgOf } from '../../utils/ticketUtils';
import { AnimatedCard, PressableScale, FadeIn } from '../../components/Animated';
import { getRoleConfig } from './roleConfig';
import { PORTAL_URL } from '../../utils/portal';

// Field-service schedule buckets, as on the FSE Home (2026-12-09): Active is being worked on (Onsite, Pending),
// Upcoming is not started yet (Assigned to FSE), whatever its day; the day strip picks the day.
const bucketOf = (t) => {
  if (isAbsence(t)) return 'absence'; // a day off: counted only under All
  if (isDone(t.status)) return 'done';
  if (['ONSITE', 'SERVICE_PENDING', 'IN_ASSESSMENT', 'ESCALATED'].includes(t.status)) return 'active';
  return 'upcoming'; // ASSIGNED_FSE, PENDING_ACCOUNTING, OPEN
};

const ROLE_META = {
  support: { role: 'Support Desk', tag: 'SUPPORT' },
  branch_manager: { role: 'Branch Manager', tag: 'MANAGER' },
  fse: { role: 'Field Service Engineer', tag: 'FIELD SERVICE' },
};

export default function HomeScreen({ navigation }) {
  const { colors, spacing, radius, shadow } = useTheme();
  const { user } = useAuth();
  const { tickets, getTicketsByFSE, loadingJobs, refreshJobs } = useTickets();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => { setRefreshing(true); await refreshJobs(); setRefreshing(false); };
  const cfg = getRoleConfig(user?.role, colors);
  const meta = ROLE_META[user?.role] || ROLE_META.support;
  const styles = React.useMemo(() => makeStyles(colors, spacing, radius, shadow, cfg.accent), [colors, cfg.accent]);

  const [filter, setFilter] = useState('all');
  const [pickedDay, setPickedDay] = useState(null);
  const stripRef = useRef(null);

  const myTickets = cfg.scope === 'mine' ? getTicketsByFSE(user?.uid) : tickets;

  // Day strip (portal tickets have dates; demo tickets don't, so the strip stays hidden there).
  // Opens on today when there is work today, else on all days.
  const today = isoDay(new Date());
  const ticketDays = useMemo(() => new Map(myTickets.map(t => [t.id, daysOf(t)])), [myTickets]);
  const days = useMemo(() => {
    const all = new Set([...ticketDays.values()].flat());
    // Portal mode: always today and the next 6 days, so an empty day ahead shows as 0.
    if (PORTAL_URL) for (let i = 0; i < 7; i++) all.add(isoDay(new Date(Date.now() + i * 86400000)));
    return [...all].sort();
  }, [ticketDays, today]);
  const day = pickedDay || ([...ticketDays.values()].some(d => d.includes(today)) ? today : 'all');
  const onDay = (t, d) => d === 'all' || ticketDays.get(t.id)?.includes(d);
  const dayCount = (d) => myTickets.filter(t => onDay(t, d)).length;
  const dayLabel = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const dayTickets = myTickets.filter(t => onDay(t, day));

  const counts = {
    all: dayTickets.length,
    active: dayTickets.filter(t => bucketOf(t) === 'active').length,
    upcoming: dayTickets.filter(t => bucketOf(t) === 'upcoming').length,
    done: dayTickets.filter(t => bucketOf(t) === 'done').length,
  };
  const filtered = filter === 'all' ? dayTickets : dayTickets.filter(t => bucketOf(t) === filter);
  const title = day === today ? "Today's Schedule" : day === 'all' ? 'All Days' : `Schedule · ${dayLabel(day)}`;

  const badgeFor = (t) => {
    // A day off keeps its On Leave / Absent tag, a canceled or moved ticket its own word.
    if (isAbsence(t) || isCalledOff(t)) return { text: statusLabelOf(t), bg: statusBgOf(t), color: statusColorOf(t) };
    const s = t.status;
    const b = bucketOf(t);
    if (b === 'done') return { text: 'Done', bg: colors.successBg, color: colors.success };
    if (b === 'active') return { text: 'Active', bg: colors.infoBg, color: colors.info };
    return { text: statusLabelOf(t), bg: colors.surfaceAlt, color: colors.textMuted };
  };

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = (user?.name || 'User').split(' ')[0];
  const initials = (user?.name || 'U').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

  const openTicket = (id) => navigation.navigate(cfg.detailRoute, { ticketId: id });

  const FILTERS = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'active', label: `Active (${counts.active})` },
    { key: 'upcoming', label: `Upcoming (${counts.upcoming})` },
    { key: 'done', label: `Done (${counts.done})` },
  ];

  return (
    <View style={styles.container}>
      {/* Brand top bar */}
      <View style={styles.brandBar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image
            source={require('../../../assets/es-red-black.png')}
            style={{ width: 44, height: 44 }}
            resizeMode="contain"
          />
          <PortalHomeLink />
        </View>
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshJobs ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
      >
        {/* Tech/role header */}
        <FadeIn>
          <View style={styles.techHeader}>
            <View style={styles.techInfo}>
              <View style={styles.avatarLg}><Text style={styles.avatarLgText}>{initials}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.greeting}>{greet}, {firstName} 👋</Text>
                <Text style={styles.role}>{user?.roleLabel || meta.role}</Text>
              </View>
            </View>
            <View style={styles.serviceTag}>
              <Text style={styles.serviceTagText}>{meta.tag}</Text>
            </View>
          </View>
        </FadeIn>

        <OfflineBar />

        {/* Quick action: create (support) */}
        {cfg.canCreate && !user?.viewOnly && (
          <AnimatedCard index={0}>
            <PressableScale style={styles.createBtn} onPress={() => navigation.navigate('CreateTicket')}>
              <Ionicons name="add-circle" size={20} color="#fff" />
              <Text style={styles.createBtnText}>Create New Ticket</Text>
            </PressableScale>
          </AnimatedCard>
        )}

        {/* Today's Schedule */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>{title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {/* Web has no pull-to-refresh (react-native-web's RefreshControl does nothing), so it gets a button */}
            {Platform.OS === 'web' && refreshJobs && (
              <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh} disabled={refreshing} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Refresh the list">
                {refreshing ? <ActivityIndicator size={13} color={colors.textMuted} /> : <Ionicons name="refresh" size={13} color={colors.textMuted} />}
                <Text style={styles.countBadgeText}>Refresh</Text>
              </TouchableOpacity>
            )}
            <View style={styles.countBadge}><Text style={styles.countBadgeText}>{counts.all} {counts.all === 1 ? 'Order' : 'Orders'}</Text></View>
          </View>
        </View>

        {/* Day strip: tap a day to see that day's clients */}
        {days.length > 0 && (
          <ScrollView ref={stripRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>
            {['all', ...days].map(d => {
              const active = d === day;
              return (
                <TouchableOpacity
                  key={d}
                  onPress={() => setPickedDay(d)}
                  // Bring the opening day into view (past days come first).
                  onLayout={active ? (e) => stripRef.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 20), animated: false }) : undefined}
                  style={[styles.dayChip, active && styles.chipActive]}
                  activeOpacity={0.8}
                  accessibilityLabel={d === 'all' ? 'All days' : `${dayLabel(d)}, ${dayCount(d)} tickets`}
                >
                  <Text style={[styles.dayTop, active && styles.chipTextActive]}>
                    {d === 'all' ? 'ALL' : d === today ? 'TODAY' : new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}
                  </Text>
                  <Text style={[styles.dayMain, active && styles.chipTextActive]}>{d === 'all' ? 'Days' : dayLabel(d)}</Text>
                  <Text style={[styles.dayTop, active && styles.chipTextActive]}>{dayCount(d)}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {FILTERS.map(f => {
            const active = filter === f.key;
            return (
              <TouchableOpacity key={f.key} onPress={() => setFilter(f.key)} style={[styles.chip, active && styles.chipActive]} activeOpacity={0.8}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Job cards */}
        {filtered.length === 0 ? (
          <View style={styles.empty}>
            {loadingJobs ? <ActivityIndicator size="large" color={colors.primary} /> : <Ionicons name="clipboard-outline" size={44} color={colors.textLight} />}
            <Text style={styles.emptyText}>{loadingJobs ? 'Loading…' : day !== 'all' && dayTickets.length === 0 ? `No tickets on ${dayLabel(day)}` : 'No tickets in this view'}</Text>
          </View>
        ) : filtered.map((t, i) => {
          const bucket = bucketOf(t);
          const badge = badgeFor(t);
          const inProgress = bucket === 'active';
          return (
            <AnimatedCard key={t.id} index={i}>
              <TouchableOpacity activeOpacity={0.85} onPress={() => openTicket(t.id)} style={[styles.jobCard, inProgress && styles.jobCardActive]}>
                <View style={styles.jobRow}>
                  <View style={styles.timeCol}>
                    <Text style={styles.timeMain}>{dayOf(t)}</Text>
                    <Text style={[styles.timeTag, inProgress && { color: colors.info }]}>
                      {isCalledOff(t) ? '' : bucket === 'done' ? 'Completed' : bucket === 'active' ? 'In Progress' : bucket === 'absence' ? '' : 'Next Up'}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.jobHeader}>
                      <Text style={styles.jobTitle} numberOfLines={1}>{t.clientName}</Text>
                      <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.statusBadgeText, { color: badge.color }]}>{badge.text}</Text>
                      </View>
                    </View>
                    <Text style={styles.jobSub} numberOfLines={1}>{t.clientConcern || t.concern}</Text>
                    <View style={styles.jobFooter}>
                      <Text style={styles.jobNo}>{t.ticketNo}{t.nsStatus?.closed ? ' 🔒' : ''}</Text>
                      {t.assignedFSEName ? (
                        <Text style={styles.estText}>{t.assignedFSEName}</Text>
                      ) : t.scheduledDate ? (
                        <Text style={styles.estText}>{fullDateOf(t)}</Text>
                      ) : null}
                    </View>
                    <PressableScale style={styles.openBtn} onPress={() => openTicket(t.id)}>
                      <Ionicons name="open-outline" size={15} color="#fff" />
                      <Text style={styles.openBtnText}>Open Ticket</Text>
                    </PressableScale>
                  </View>
                </View>
              </TouchableOpacity>
            </AnimatedCard>
          );
        })}

        <View style={{ height: 30 }} />
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors, spacing, radius, shadow, accent) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  brandBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingTop: 54, paddingHorizontal: 20, paddingBottom: 14,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: accent, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 14 },

  scroll: { padding: 20 },
  techHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  techInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatarLg: { width: 44, height: 44, borderRadius: 22, backgroundColor: accent, justifyContent: 'center', alignItems: 'center' },
  avatarLgText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  greeting: { fontSize: 16, fontWeight: '800', color: colors.text },
  role: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  serviceTag: { backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  serviceTagText: { color: colors.danger, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },

  createBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: accent, borderRadius: radius.md, paddingVertical: 14, marginBottom: 20, ...shadow.glow(accent) },
  createBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  countBadge: { backgroundColor: colors.surfaceAlt, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  countBadgeText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  refreshBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3 },

  chipRow: { gap: 8, paddingBottom: 16 },
  dayRow: { gap: 8, paddingBottom: 12 },
  dayChip: { width: 68, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  dayTop: { fontSize: 10, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.5 },
  dayMain: { fontSize: 13, fontWeight: '800', color: colors.text, marginVertical: 2 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, marginRight: 8, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: accent, borderColor: accent },
  chipText: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  chipTextActive: { color: '#fff', fontWeight: '700' },

  jobCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  jobCardActive: { borderColor: 'rgba(59,130,246,0.4)' },
  jobRow: { flexDirection: 'row', gap: 14 },
  timeCol: { width: 66 },
  timeMain: { fontSize: 13, fontWeight: '800', color: colors.text },
  timeTag: { fontSize: 11, color: colors.textMuted, marginTop: 2, fontWeight: '600' },
  jobHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  jobTitle: { fontSize: 15, fontWeight: '700', color: colors.text, flex: 1, marginRight: 8 },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  statusBadgeText: { fontSize: 10, fontWeight: '700' },
  jobSub: { fontSize: 12, color: colors.textMuted, marginBottom: 8 },
  jobFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  jobNo: { fontSize: 11, color: colors.textLight, fontWeight: '600' },
  estText: { fontSize: 11, color: colors.textLight, fontWeight: '600' },
  openBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: accent, borderRadius: 10, paddingVertical: 10 },
  openBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  empty: { alignItems: 'center', paddingVertical: 50, gap: 10 },
  emptyText: { fontSize: 14, color: colors.textLight },
});
