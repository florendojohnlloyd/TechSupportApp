import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView,
  TextInput, Image, Animated, Easing, Dimensions, Linking, Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { PressableScale } from '../../components/Animated';
import UpdateBar from '../../components/UpdateBar';
import { PORTAL_URL } from '../../utils/portal';

const { width: W } = Dimensions.get('window');

const RED      = '#E53E3E';
const WHITE    = '#FFFFFF';
const BLACK    = '#111111';
const GRAY     = '#94A3B8';
const INPUT_BG = '#F8FAFC';
const BORDER   = '#E2E8F0';

const REMEMBER_KEY = '@techsupport_remember_email';

export default function LoginScreen() {
  const { login, sessionNotice } = useAuth();

  const [email,        setEmail]        = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember,     setRemember]     = useState(false);
  const [error,        setError]        = useState(sessionNotice || '');
  const [loading,      setLoading]      = useState(false);
  const [slow,         setSlow]         = useState(false);

  // "Remember me" keeps the email only, never the password.
  useEffect(() => {
    AsyncStorage.getItem(REMEMBER_KEY)
      .then(saved => { if (saved) { setEmail(saved); setRemember(true); } })
      .catch(() => {});
  }, []);

  const forgotPassword = () => {
    if (PORTAL_URL) Linking.openURL(`${PORTAL_URL}/login`);
    else Alert.alert('Demo accounts', 'Every demo account uses the password demo123.');
  };

  const logoAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logoAnim, { toValue: 1, duration: 600, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.timing(formAnim, { toValue: 1, duration: 500, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    ]).start();
  }, []);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setError('Please enter your email and password.');
      return;
    }
    setError('');
    setLoading(true);
    // A sleeping server (staging) or weak signal can take up to a minute: say so instead of looking stuck.
    const slowTimer = setTimeout(() => setSlow(true), 5000);
    const result = await login(email.trim(), password);
    clearTimeout(slowTimer);
    setSlow(false);
    setLoading(false);
    if (!result.success) { setError(result.message); return; }
    (remember ? AsyncStorage.setItem(REMEMBER_KEY, email.trim()) : AsyncStorage.removeItem(REMEMBER_KEY)).catch(() => {});
  };

  const quickFill = (e) => { setEmail(e); setPassword('demo123'); setError(''); };

  const DEMO_ACCOUNTS = [
    { role: 'Support',        email: 'support@demo.com', icon: 'headset-outline'   },
    { role: 'Branch Manager', email: 'manager@demo.com', icon: 'briefcase-outline' },
    { role: 'Field Engineer', email: 'fse@demo.com',     icon: 'construct-outline' },
  ];

  const logoSlide = logoAnim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });
  const formSlide = formAnim.interpolate({ inputRange: [0, 1], outputRange: [24,  0] });

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={styles.scrollView}
        >

          {/* ── Logo ── */}
          <Animated.View
            style={[
              styles.logoSection,
              { opacity: logoAnim, transform: [{ translateY: logoSlide }] },
            ]}
          >
            <Image
              source={require('../../../assets/es-logo.png')}
              style={styles.logoImg}
              resizeMode="contain"
            />
            <View style={styles.titleRow}>
              <Text style={styles.titleBlack}>TECHNICAL </Text>
              <Text style={styles.titleRed}>SUPPORT</Text>
            </View>
            <Text style={styles.tagline}>SOLVE  •  SUPPORT  •  KEEP YOU CONNECTED</Text>
          </Animated.View>

          {/* ── Form card ── */}
          <Animated.View
            style={[
              styles.card,
              { opacity: formAnim, transform: [{ translateY: formSlide }] },
            ]}
          >
            {/* Username */}
            <View style={styles.inputWrap}>
              <Ionicons name="person-outline" size={20} color={GRAY} style={styles.inputIcon} />
              <TextInput
                placeholder="Username"
                placeholderTextColor={GRAY}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
              />
            </View>

            {/* Password */}
            <View style={styles.inputWrap}>
              <Ionicons name="lock-closed-outline" size={20} color={GRAY} style={styles.inputIcon} />
              <TextInput
                placeholder="Password"
                placeholderTextColor={GRAY}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                style={styles.input}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={GRAY} />
              </TouchableOpacity>
            </View>

            {/* Remember + Forgot */}
            <View style={styles.optionRow}>
              <TouchableOpacity
                style={styles.rememberRow}
                onPress={() => setRemember(r => !r)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: remember }}
              >
                <View style={[styles.checkbox, remember && styles.checkboxOn]}>
                  {remember && <Ionicons name="checkmark" size={13} color={WHITE} />}
                </View>
                <Text style={styles.rememberText}>Remember me</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={forgotPassword} accessibilityRole="link">
                <Text style={styles.forgotText}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>

            {/* Error */}
            {!!error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={15} color={RED} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Login button */}
            <PressableScale onPress={handleLogin} disabled={loading}>
              <View style={[styles.loginBtn, loading && { opacity: 0.75 }]}>
                <Text style={styles.loginBtnText}>{loading ? 'Signing in...' : 'Login'}</Text>
                {!loading && <Ionicons name="arrow-forward" size={18} color={WHITE} />}
              </View>
            </PressableScale>
            {loading && slow && (
              <Text style={styles.slowText}>Still signing in… The server may be waking up or the signal is weak. This can take up to a minute.</Text>
            )}

            {/* Demo quick login (demo data only; portal accounts type their own login) */}
            {!PORTAL_URL && <View style={styles.demoWrap}>
              <Text style={styles.demoLabel}>Quick Login</Text>
              <View style={styles.demoRow}>
                {DEMO_ACCOUNTS.map((acc) => (
                  <TouchableOpacity
                    key={acc.email}
                    style={styles.demoChip}
                    onPress={() => quickFill(acc.email)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name={acc.icon} size={13} color={RED} />
                    <Text style={styles.demoChipText}>{acc.role}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>}
          </Animated.View>

          {/* ── Need Help ── */}
          <View style={styles.helpRow}>
            <View style={styles.helpIconWrap}>
              <Ionicons name="headset-outline" size={20} color={RED} />
            </View>
            <View>
              <Text style={styles.helpTitle}>Need Help?</Text>
              <Text style={styles.helpSub}>Contact Technical Support</Text>
            </View>
          </View>

          <UpdateBar />

        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: WHITE },
  kav:        { flex: 1, width: '100%' },
  scrollView: { flex: 1, width: '100%' },

  scroll: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 60,
    paddingBottom: 40,
    alignItems: 'center',
    maxWidth: 480,
    alignSelf: 'center',
    width: '100%',
  },

  // Logo
  logoSection: { alignItems: 'center', marginBottom: 32, width: '100%' },
  logoImg:     { width: 150, height: 150, marginBottom: 14 },
  titleRow:    { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  titleBlack:  { fontSize: 22, fontWeight: '800', color: BLACK, letterSpacing: 3 },
  titleRed:    { fontSize: 22, fontWeight: '800', color: RED,   letterSpacing: 3 },
  tagline:     { fontSize: 9,  color: GRAY, letterSpacing: 2, fontWeight: '600' },

  // Card
  card: {
    width: '100%',
    backgroundColor: WHITE,
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 24,
  },

  // Inputs
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: INPUT_BG,
    borderRadius: 12, borderWidth: 1.5, borderColor: BORDER,
    paddingHorizontal: 14, marginBottom: 14,
  },
  inputIcon: { marginRight: 10 },
  input:     { flex: 1, paddingVertical: 15, fontSize: 15, color: BLACK },
  eyeBtn:    { padding: 4 },

  // Options
  optionRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  rememberRow:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkbox:     { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: BORDER, alignItems: 'center', justifyContent: 'center' },
  checkboxOn:   { backgroundColor: RED, borderColor: RED },
  rememberText: { fontSize: 13, color: GRAY },
  forgotText:   { fontSize: 13, color: RED, fontWeight: '600' },

  // Error
  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#FEF2F2',
    borderRadius: 10, padding: 10, marginBottom: 12,
    borderWidth: 1, borderColor: '#FECACA',
  },
  errorText: { color: RED, fontSize: 13, flex: 1 },
  slowText: { color: '#64748B', fontSize: 12, textAlign: 'center', marginTop: 10, lineHeight: 17 },

  // Login button
  loginBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: RED, borderRadius: 12, paddingVertical: 17, marginBottom: 20,
    shadowColor: RED, shadowOpacity: 0.35, shadowRadius: 12, elevation: 6,
  },
  loginBtnText: { color: WHITE, fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },

  // Demo
  demoWrap:     { alignItems: 'center' },
  demoLabel:    { fontSize: 10, color: GRAY, letterSpacing: 2, fontWeight: '600', marginBottom: 10, textTransform: 'uppercase' },
  demoRow:      { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  demoChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1, borderColor: '#FECACA',
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7,
  },
  demoChipText: { fontSize: 11, color: BLACK, fontWeight: '600' },

  // Help
  helpRow:      { flexDirection: 'row', alignItems: 'center', gap: 12 },
  helpIconWrap: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: '#FEF2F2',
    borderWidth: 1, borderColor: '#FECACA',
    justifyContent: 'center', alignItems: 'center',
  },
  helpTitle: { fontSize: 14, fontWeight: '700', color: BLACK },
  helpSub:   { fontSize: 12, color: GRAY, marginTop: 1 },
});
