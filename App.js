import 'react-native-gesture-handler';
import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { View, Text, StyleSheet, Platform, Alert, TouchableOpacity, useWindowDimensions } from 'react-native';
import { AuthProvider } from './src/context/AuthContext';
import { TicketProvider } from './src/context/TicketContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { useAuth } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import SplashScreen from './src/screens/auth/SplashScreen';
import { FRAME_MIN } from './src/components/AppBar';
import { stampActivity, endIfIdle, idleSoon, PORTAL_URL } from './src/utils/portal';
import { startPwa } from './src/utils/pwa';

startPwa(); // before the splash: the browser's offer to install, and a tapped notification, come early

// ── Error Boundary — shows the crash message instead of black screen ──
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <View style={eb.container}>
          <Text style={eb.title}>Something went wrong</Text>
          <Text style={eb.msg}>{String(this.state.error)}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}
const eb = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B1120', justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { color: '#F87171', fontSize: 18, fontWeight: '800', marginBottom: 12 },
  msg: { color: '#94A3B8', fontSize: 13, textAlign: 'center', lineHeight: 20 },
});

// Web build on a laptop (window FRAME_MIN wide or more): the app sits in a phone frame in the middle, as on a phone.
// On a phone's browser it fills the screen. Web dialogs and sheets (Modals) sit outside the app's views, so a style
// rule puts them on the frame's screen; the frame and the rule use the same size.
const SCREEN_W = 390;
const screenHeight = (windowH) => Math.min(844, windowH - 68); // 844: a phone's height; 68 = bezels + margin
// From this window width the Web View | Mobile View switch (~200 px) fits beside the 410 px frame with room to spare.
const VIEW_SWITCH_MIN = 900;
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const css = document.createElement('style');
  css.textContent = `@media (min-width:${FRAME_MIN}px){[aria-modal="true"]{left:calc(50% - ${SCREEN_W / 2}px)!important;`
    + `right:auto!important;width:${SCREEN_W}px!important;top:calc(50% - min(844px,calc(100vh - 68px))/2)!important;`
    + `bottom:auto!important;height:min(844px,calc(100vh - 68px))!important;border-radius:34px;overflow:hidden}}`
    // As on a phone: no scrollbars on the frame's screen (wheel, trackpad and Shift+wheel still scroll).
    + `@media (min-width:${FRAME_MIN}px){#fse-screen *,[aria-modal="true"] *{scrollbar-width:none}`
    + `#fse-screen *::-webkit-scrollbar,[aria-modal="true"] *::-webkit-scrollbar{display:none}}`;
  document.head.appendChild(css);
  // react-native-web's Alert.alert does nothing, so errors and refusals would go unseen: use the browser's alert.
  // shortcut: no button callbacks (none of the app's alerts has one); use window.confirm when one needs a choice.
  Alert.alert = (title, message) => window.alert([title, message].filter(Boolean).join('\n\n'));
  // The portal's idle rule (see portal.js): stamp the person's own input, never background polls, and end the
  // session once their limit passed without it (ThemedApp checks every 5 seconds and warns in the last minute).
  ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll', 'wheel'].forEach(e => window.addEventListener(e, () => stampActivity(), { passive: true }));
}

function ThemedApp() {
  const { isDark, colors } = useTheme();
  const { user } = useAuth();
  const win = useWindowDimensions();
  const [idleWarn, setIdleWarn] = useState(false);
  const [route, setRoute] = useState();
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const t = setInterval(() => { endIfIdle(); setIdleWarn(idleSoon()); }, 5000);
    return () => clearInterval(t);
  }, []);
  // The phone's own status bar above the installed web app takes this color.
  useEffect(() => {
    if (Platform.OS === 'web') document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.bg);
  }, [colors.bg]);
  const app = (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AppNavigator onRouteChange={setRoute} />
    </>
  );
  if (Platform.OS !== 'web') return app;
  const framed = win.width >= FRAME_MIN;
  return (
    <View style={[layout.fill, framed && layout.desk, { backgroundColor: isDark ? '#0B1120' : '#EEF1F5' }]}>
      {/* The Support Scheduler's Web View | Mobile View switch (the portal has the same one): this app is Mobile View.
          Only on Home, like the Web View link there: leaving is a full page load, and a form's unsent text would be lost. */}
      {framed && !!PORTAL_URL && win.width >= VIEW_SWITCH_MIN && route === 'HomeMain' && (
        <View accessibilityRole="group" accessibilityLabel="Scheduler view" style={[layout.viewSwitch, { backgroundColor: colors.bgElevated, borderColor: colors.border }]}>
          <TouchableOpacity
            accessibilityRole="link"
            accessibilityLabel="Web View: the Support Scheduler page"
            onPress={() => window.location.assign('/scheduler')}
            style={layout.viewTab}
            activeOpacity={0.8}
          >
            <Text style={[layout.viewText, { color: colors.textMuted }]}>Web View</Text>
          </TouchableOpacity>
          <View aria-current="true" style={[layout.viewTab, { backgroundColor: colors.primary }]}>
            <Text style={[layout.viewText, { color: '#fff' }]}>Mobile View</Text>
          </View>
        </View>
      )}
      <View
        nativeID="fse-screen"
        style={framed ? [layout.phone, { height: screenHeight(win.height) + 20, backgroundColor: colors.bg }] : layout.fill}
      >
        {user?.impersonating && (
          <Text accessibilityRole="alert" style={[layout.banner, layout.switched]}>
            Switch User: you are viewing as {user.name}. Switch back on the portal dashboard.
          </Text>
        )}
        {idleWarn && (
          <Text accessibilityRole="alert" style={layout.banner}>
            You will be signed out in 1 minute for inactivity. Tap or move the mouse to stay signed in.
          </Text>
        )}
        {app}
      </View>
    </View>
  );
}
const layout = StyleSheet.create({
  fill: { flex: 1 },
  desk: { alignItems: 'center', justifyContent: 'center' },
  // The screen is SCREEN_W wide inside a 10 px dark bezel (views are border-box, so the size includes it) with rounded corners, as in the mockup.
  phone: {
    width: SCREEN_W + 20, borderWidth: 10, borderColor: '#111827', borderRadius: 44, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 30, shadowOffset: { width: 0, height: 12 },
  },
  banner: { backgroundColor: '#B45309', color: '#fff', padding: 10, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  switched: { backgroundColor: '#7C3AED' },
  viewSwitch: { position: 'absolute', top: 16, right: 16, zIndex: 1, flexDirection: 'row', borderWidth: 1, borderRadius: 999, padding: 3 },
  viewTab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  viewText: { fontSize: 13, fontWeight: '700' },
});

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 3000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ErrorBoundary>
          {showSplash ? (
            <>
              <StatusBar style="light" />
              <SplashScreen />
            </>
          ) : (
            <ThemeProvider>
              <AuthProvider>
                <TicketProvider>
                  <ThemedApp />
                </TicketProvider>
              </AuthProvider>
            </ThemeProvider>
          )}
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
