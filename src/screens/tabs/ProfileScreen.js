import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, TextInput, Modal, Pressable, Platform, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AnimatedCard, PressableScale, SuccessModal, ConfirmModal } from '../../components/Animated';
import { getRoleConfig } from './roleConfig';
import { ViewAsPicker } from '../../components/ViewAs';
import { usePhoneChoices } from '../../components/AppBar';
import { INSTALLED, PORTAL_URL } from '../../utils/portal';
import { BUILD } from '../../utils/pwa';
import * as Updates from 'expo-updates';
import appJson from '../../../app.json';

// Which version this phone runs, for testers' reports: the APK's own code, or the date of the
// auto-update it got (EAS Update, see docs/SETUP.md). The web build: app version, "web", and which build the portal serves.
const VERSION = Platform.OS === 'web' ? `${appJson.expo.version} · web ${BUILD}`.trim() : `${Updates.runtimeVersion || '1.0.0'} · ${!Updates.createdAt ? 'dev' : Updates.isEmbeddedLaunch ? 'APK' : 'update'} ${
  Updates.createdAt ? Updates.createdAt.toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}`.trim();

export default function ProfileScreen({ navigation }) {
  const { colors, spacing, radius, shadow, isDark, toggleTheme } = useTheme();
  const { user, realUser, logout, updateProfile, canViewAs, viewAs, stopViewAs } = useAuth();
  const cfg = getRoleConfig(user?.role, colors);

  // About also checks for a newer version (phones with auto-update; the web build is the portal's own copy).
  const openAbout = async () => {
    const about = { type: 'success', variant: 'info', title: 'About' };
    const text = `Tech Support ${VERSION}`;
    if (INSTALLED) { setModal({ ...about, message: `${text}\n\nThe app updates by itself. When a new version is ready, a bar at the bottom offers Restart.` }); return; }
    if (Platform.OS === 'web') { setModal({ ...about, message: `${text}\n\nThe web version updates with the portal: reload the page to get the latest.` }); return; }
    if (!Updates.isEnabled) { setModal({ ...about, message: text }); return; }
    setModal({ ...about, message: `${text}\n\nChecking for updates…` });
    try {
      if (!(await Updates.checkForUpdateAsync()).isAvailable) { setModal({ ...about, message: `${text}\n\nYou have the latest version.` }); return; }
      await Updates.fetchUpdateAsync();
      setModal({ type: 'confirm', variant: 'info', title: 'Update ready', message: 'A newer version was downloaded. Restart the app to use it?', confirmLabel: 'Restart', onConfirm: () => Updates.reloadAsync().catch(() => {}) });
    } catch {
      setModal({ ...about, variant: 'warning', message: `${text}\n\nCan't check for updates right now. Check your internet and try again.` });
    }
  };
  const styles = React.useMemo(() => makeStyles(colors, spacing, radius, shadow, cfg.accent), [colors, cfg.accent]);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '' });
  const [modal, setModal] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const closeModal = () => setModal(null);

  // The web's install and notifications, with their state (the strip above the tabs offers the same).
  const phoneChoices = usePhoneChoices();
  const choose = async (c) => {
    setModal({ type: 'success', variant: 'info', title: c.title, message: 'One moment…' });
    const said = await c.act();
    setModal(said ? { type: 'success', ...said } : null);
  };

  const initials = (user?.name || 'U').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

  const openEdit = () => {
    setForm({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '' });
    setEditing(true);
  };

  const save = () => {
    if (!form.name.trim()) {
      setModal({ type: 'success', variant: 'warning', title: 'Required', message: 'Name cannot be empty.' });
      return;
    }
    updateProfile({ name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() });
    setEditing(false);
    setModal({ type: 'success', variant: 'success', title: 'Saved', message: 'Saved on this phone only. To change it for the office, ask your Scheduler admin.' });
  };

  const doLogout = () => setModal({
    type: 'confirm', variant: 'danger',
    title: 'Log Out',
    message: `Sign out of ${(realUser || user)?.name}'s account?`,
    confirmLabel: 'Log Out',
    onConfirm: () => { closeModal(); logout(); },
  });

  return (
    <View style={styles.container}>
      <LinearGradient colors={cfg.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Profile card */}
        <AnimatedCard index={0}>
          <View style={styles.profileCard}>
            <View style={[styles.avatar, { backgroundColor: cfg.accent }]}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <Text style={styles.name}>{user?.name}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.rolePill}>
              <Text style={[styles.rolePillText, { color: cfg.accent }]}>{user?.roleLabel || cfg.title}</Text>
            </View>
            <PressableScale style={[styles.editBtn, { borderColor: cfg.accent }]} onPress={openEdit}>
              <Ionicons name="create-outline" size={16} color={cfg.accent} />
              <Text style={[styles.editBtnText, { color: cfg.accent }]}>Edit Profile</Text>
            </PressableScale>
          </View>
        </AnimatedCard>

        {/* Account */}
        <Text style={styles.section}>Account</Text>
        <AnimatedCard index={1}>
          <Row styles={styles} colors={colors} icon="person-outline" iconBg={cfg.accent} title="Account Settings" sub="Manage your account details" onPress={openEdit} />
          <Row styles={styles} colors={colors} icon="call-outline" iconBg={colors.info} title="Phone" sub={user?.phone || 'Not set'} onPress={openEdit} />
          {/* Branch Managers and programmers: see the app as one of their people (view only) */}
          {canViewAs && (
            <Row
              styles={styles} colors={colors} icon={viewAs ? 'eye-off-outline' : 'eye-outline'} iconBg={colors.purple}
              title={viewAs ? 'Exit View as' : 'View as…'}
              sub={viewAs ? 'Back to your own screens' : 'See the app as one of your people (view only)'}
              onPress={() => (viewAs ? stopViewAs() : setPickerOpen(true))}
            />
          )}
        </AnimatedCard>

        {/* Preferences */}
        <Text style={styles.section}>Application</Text>
        <View style={styles.rowCard}>
          <View style={styles.rowLeft}>
            <View style={[styles.rowIcon, { backgroundColor: colors.purpleBg }]}>
              <Ionicons name={isDark ? 'moon' : 'sunny'} size={18} color={colors.purple} />
            </View>
            <View>
              <Text style={styles.rowTitle}>Theme</Text>
              <Text style={styles.rowSub}>{isDark ? 'Dark' : 'Light'}</Text>
            </View>
          </View>
          <Switch value={isDark} onValueChange={toggleTheme} trackColor={{ false: colors.border, true: cfg.accent }} thumbColor="#fff" />
        </View>
        <AnimatedCard index={2}>
          {phoneChoices.map(c => (
            <Row key={c.key} styles={styles} colors={colors} icon={c.icon} iconBg={colors.warning} title={c.title} sub={c.sub} onPress={() => choose(c)} />
          ))}
          {!(Platform.OS === 'web' && PORTAL_URL) && (
            <Row styles={styles} colors={colors} icon="notifications-outline" iconBg={colors.warning} title="Notification Settings" sub="Customize your notifications" onPress={() => setModal({ type: 'success', variant: 'info', title: 'Notifications', message: 'Notification preferences coming soon.' })} />
          )}
          <Row styles={styles} colors={colors} icon="help-circle-outline" iconBg={colors.success} title="Help & Support" sub="FAQs and contact information" onPress={() => setModal({ type: 'success', variant: 'info', title: 'Help & Support', message: 'Contact your IT administrator for assistance.' })} />
          <Row styles={styles} colors={colors} icon="information-circle-outline" iconBg={colors.info} title="About" sub={`App version ${VERSION}`} onPress={openAbout} last />
        </AnimatedCard>

        {/* Logout */}
        <PressableScale style={styles.logoutBtn} onPress={doLogout}>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={styles.logoutText}>Log Out</Text>
        </PressableScale>

        {/* Amazon asks for this link where its addresses are shown: the portal adds them to a report's GPS coordinates. */}
        {!!PORTAL_URL && (
          <TouchableOpacity style={styles.sources} accessibilityRole="link" onPress={() => Linking.openURL('https://docs.aws.amazon.com/location/latest/developerguide/data-attribution.html')}>
            <Text style={styles.sourcesText}>Street addresses: Amazon Location data sources</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 30 }} />
      </ScrollView>

      {/* Edit modal */}
      <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setEditing(false)} />
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditing(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <Field styles={styles} colors={colors} label="Full Name" icon="person-outline" value={form.name} onChangeText={v => setForm(p => ({ ...p, name: v }))} placeholder="Your name" />
            <Field styles={styles} colors={colors} label="Email" icon="mail-outline" value={form.email} onChangeText={v => setForm(p => ({ ...p, email: v }))} placeholder="you@example.com" keyboardType="email-address" />
            <Field styles={styles} colors={colors} label="Phone" icon="call-outline" value={form.phone} onChangeText={v => setForm(p => ({ ...p, phone: v }))} placeholder="09XX XXX XXXX" keyboardType="phone-pad" />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditing(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.saveBtn, { backgroundColor: cfg.accent }]} onPress={save}>
                <Ionicons name="checkmark" size={17} color="#fff" />
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>
            </View>
            <View style={{ height: 16 }} />
          </View>
        </View>
      </Modal>

      <ViewAsPicker visible={pickerOpen} onClose={() => setPickerOpen(false)} onPicked={() => navigation.navigate('Home')} />

      {/* Confirm / Success modals */}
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

function Row({ styles, colors, icon, iconBg, title, sub, onPress, last }) {
  return (
    <TouchableOpacity style={[styles.rowCard, last && { marginBottom: 0 }]} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.rowLeft}>
        <View style={[styles.rowIcon, { backgroundColor: iconBg + '22' }]}>
          <Ionicons name={icon} size={18} color={iconBg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.rowSub} numberOfLines={1}>{sub}</Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
    </TouchableOpacity>
  );
}

function Field({ styles, colors, label, icon, value, onChangeText, placeholder, keyboardType }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        <Ionicons name={icon} size={13} color={colors.textMuted} /> {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textLight}
        keyboardType={keyboardType || 'default'}
        autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'}
        style={styles.fieldInput}
      />
    </View>
  );
}

const makeStyles = (colors, spacing, radius, shadow, accent) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingTop: 54, paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  scroll: { padding: spacing.lg },

  profileCard: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.xl, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  avatar: { width: 84, height: 84, borderRadius: radius.full, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.md },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 30 },
  name: { fontSize: 20, fontWeight: '800', color: colors.text },
  email: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  rolePill: { backgroundColor: colors.surfaceAlt, paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radius.full, marginTop: spacing.sm },
  rolePillText: { fontSize: 12, fontWeight: '700' },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: radius.full, paddingHorizontal: spacing.lg, paddingVertical: 8, marginTop: spacing.lg },
  editBtnText: { fontSize: 14, fontWeight: '700' },

  section: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing.xl, marginBottom: spacing.sm },
  rowCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
  rowIcon: { width: 40, height: 40, borderRadius: radius.md, justifyContent: 'center', alignItems: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },

  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.dangerBg, borderRadius: radius.lg, paddingVertical: 15, marginTop: spacing.xl, borderWidth: 1, borderColor: colors.danger + '55' },
  logoutText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
  sources: { alignItems: 'center', paddingVertical: 14, marginTop: spacing.sm },
  sourcesText: { fontSize: 12, color: colors.textMuted, textDecorationLine: 'underline' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, padding: spacing.xl, paddingBottom: 30 },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.lg },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  field: { marginBottom: spacing.md },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6 },
  fieldInput: { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15, color: colors.text },
  modalActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  saveBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: 14, borderRadius: radius.md },
  saveBtnText: { fontSize: 15, fontWeight: '700', color: '#fff' },
});
