import 'react-native-gesture-handler';
import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { View, Text, StyleSheet, Platform, Alert } from 'react-native';
import { AuthProvider } from './src/context/AuthContext';
import { TicketProvider } from './src/context/TicketContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { useAuth } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import SplashScreen from './src/screens/auth/SplashScreen';
import { stampActivity, endIfIdle, idleSoon } from './src/utils/portal';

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

// Web build on a laptop: the app keeps a phone-like column in the middle instead of stretching across the screen.
// Web dialogs and sheets (Modals) sit outside the app's views, so a style rule gives them the same column.
const WEB_COLUMN = 640;
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const css = document.createElement('style');
  css.textContent = `[aria-modal="true"]{max-width:${WEB_COLUMN}px;margin:0 auto}`;
  document.head.appendChild(css);
  // react-native-web's Alert.alert does nothing, so errors and refusals would go unseen: use the browser's alert.
  // shortcut: no button callbacks (none of the app's alerts has one); use window.confirm when one needs a choice.
  Alert.alert = (title, message) => window.alert([title, message].filter(Boolean).join('\n\n'));
  // The portal's idle rule (see portal.js): stamp the person's own input, never background polls, and end the
  // session after 60 minutes without it (ThemedApp checks every 5 seconds and warns in the last minute).
  ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll', 'wheel'].forEach(e => window.addEventListener(e, () => stampActivity(), { passive: true }));
}

function ThemedApp() {
  const { isDark, colors } = useTheme();
  const { user } = useAuth();
  const [idleWarn, setIdleWarn] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const t = setInterval(() => { endIfIdle(); setIdleWarn(idleSoon()); }, 5000);
    return () => clearInterval(t);
  }, []);
  const app = (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AppNavigator />
    </>
  );
  if (Platform.OS !== 'web') return app;
  return (
    <View style={[layout.fill, { backgroundColor: colors.border }]}>
      <View style={layout.column}>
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
  column: { flex: 1, width: '100%', maxWidth: WEB_COLUMN, alignSelf: 'center' },
  banner: { backgroundColor: '#B45309', color: '#fff', padding: 10, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  switched: { backgroundColor: '#7C3AED' },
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
