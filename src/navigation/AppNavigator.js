import 'react-native-gesture-handler';
import React, { useEffect, useMemo, useState } from 'react';
import { NavigationContainer, useNavigationContainerRef, getStateFromPath } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, BottomTabBar } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import { useTheme } from '../context/ThemeContext';
import { ViewAsBar } from '../components/ViewAs';
import UpdateBar from '../components/UpdateBar';
import AppBar from '../components/AppBar';
import { onOpen, keepPush } from '../utils/pwa';

import LoginScreen from '../screens/auth/LoginScreen';

// Shared tab screens
import HomeScreen from '../screens/tabs/HomeScreen';
import FSEHomeScreen from '../screens/tabs/FSEHomeScreen';
import RoutesScreen from '../screens/tabs/RoutesScreen';
import TicketsScreen from '../screens/tabs/TicketsScreen';
import NotificationsScreen from '../screens/tabs/NotificationsScreen';
import ProfileScreen from '../screens/tabs/ProfileScreen';

// Detail / create screens (per role)
import DemoCreateTicketScreen from '../screens/support/CreateTicketScreen';
import PortalCreateTicketScreen from '../screens/support/PortalCreateTicketScreen';
import TicketDetailScreen from '../screens/support/TicketDetailScreen';
import { PORTAL_URL } from '../utils/portal';

// Connected to the portal, a new ticket starts from a NetSuite case and becomes a Scheduler job.
const CreateTicketScreen = PORTAL_URL ? PortalCreateTicketScreen : DemoCreateTicketScreen;
import BMTicketDetailScreen from '../screens/branchmanager/BMTicketDetailScreen';
import FSETicketDetailScreen from '../screens/fse/FSETicketDetailScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// A ticket opened from a notification or an address can be newer than the list: the list is loaded once before the
// screen says it is not there. The ticket's screen stays underneath, so nothing typed in it is lost meanwhile.
function withTicket(Screen) {
  return function TicketRoute(props) {
    const { getTicket, refreshJobs, loadingJobs } = useTickets();
    const { userRole } = useAuth();
    const { colors } = useTheme();
    const [looked, setLooked] = useState(refreshJobs ? '' : 'loaded'); // the demo has no list to load
    const missing = !getTicket(props.route.params?.ticketId);
    // A moment later: an app that just opened then started its own load of the list, and one is enough on a weak signal.
    useEffect(() => {
      if (!missing || looked || loadingJobs) return undefined;
      const soon = setTimeout(() => refreshJobs().then(list => setLooked(list ? 'loaded' : 'failed'), () => setLooked('failed')), 200);
      return () => clearTimeout(soon);
    }, [missing, looked, loadingJobs]);
    const failed = looked === 'failed';
    return (
      <View style={{ flex: 1 }}>
        <Screen {...props} />
        {missing && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }]}>
            {!looked ? <ActivityIndicator size="large" color={colors.primary} /> : (
              <>
                <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22, textAlign: 'center' }}>
                  {failed ? 'This ticket could not be loaded. Check your signal and try again.'
                    : userRole === 'fse' ? 'This ticket is no longer on your list. Please call the office.'
                      : 'Ticket not found. It may have been deleted.'}
                </Text>
                <TouchableOpacity onPress={() => (failed ? setLooked('') : props.navigation.popToTop())} accessibilityRole="button" style={{ backgroundColor: colors.primary, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 }}>
                  <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{failed ? 'Try again' : 'Back to the list'}</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
      </View>
    );
  };
}

// Detail screens available per role (registered inside each stack), the ticket's own first
const DETAIL_SCREENS = {
  support: [
    { name: 'TicketDetail', component: withTicket(TicketDetailScreen) },
    { name: 'CreateTicket', component: CreateTicketScreen },
  ],
  branch_manager: [
    { name: 'BMTicketDetail', component: withTicket(BMTicketDetailScreen) },
    ...(PORTAL_URL ? [{ name: 'CreateTicket', component: CreateTicketScreen }] : []),
  ],
  fse: [
    { name: 'FSETicketDetail', component: withTicket(FSETicketDetailScreen) },
  ],
};
// getId: another ticket opened from a notification gets its own screen; without it the open screen would swap its ticket
// and keep what was typed for the one before.
const detailScreens = (role) => (DETAIL_SCREENS[role] || []).map(s => (
  <Stack.Screen key={s.name} name={s.name} component={s.component} getId={({ params }) => params?.ticketId} />
));

// ── Home stack (Home + role detail/create screens) ──────────────
// Home opens tickets in its own stack, so Back returns to Home (opened in the Tickets tab, a ticket could be that
// stack's only screen and Back did nothing).
function HomeStack() {
  const { userRole } = useAuth();
  const Home = userRole === 'fse' ? FSEHomeScreen : HomeScreen;
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeMain" component={Home} />
      {detailScreens(userRole)}
    </Stack.Navigator>
  );
}

// ── Tickets stack (list + detail + create) ──────────────────────
function TicketsStack() {
  const { userRole } = useAuth();
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="TicketsList" component={TicketsScreen} />
      {detailScreens(userRole)}
    </Stack.Navigator>
  );
}

// Web build: every screen gets its own address, so the browser's Back button and a page refresh stay in the app.
// Detail paths repeat under tickets/ for the Tickets tab's own stack. The phone app keeps no linking.
const detailPaths = (prefix) => ({
  FSETicketDetail: `${prefix}job/:ticketId`,
  BMTicketDetail: `${prefix}ticket/:ticketId`,
  TicketDetail: `${prefix}case/:ticketId`,
  CreateTicket: `${prefix}new`,
});
const linking = Platform.OS === 'web' ? {
  prefixes: [],
  config: {
    path: process.env.EXPO_BASE_URL, // '/fse' in the portal's copy (app.config.js), so addresses read /fse/job/42
    screens: {
      Login: 'login',
      Main: {
        screens: {
          Home: { initialRouteName: 'HomeMain', screens: { HomeMain: '', ...detailPaths('') } },
          Tickets: { initialRouteName: 'TicketsList', screens: { TicketsList: 'tickets', ...detailPaths('tickets/') } },
          Routes: 'routes',
          Notifications: 'notifications',
          Profile: 'profile',
        },
      },
    },
  },
} : undefined;
// A notification's address is always /fse/job/<id>, whoever gets it: everyone opens it on their own screen.
const TICKET_PATH = /\/(?:job|ticket|case)\/([^/?#]+)/;
const OWN_PATH = { fse: 'job', branch_manager: 'ticket', support: 'case' };
const linkingFor = (role) => linking && {
  ...linking,
  getStateFromPath: (path, config) => getStateFromPath(path.replace(TICKET_PATH, `/${OWN_PATH[role] || 'job'}/$1`), config),
};
const ticketIn = (path) => path.match(TICKET_PATH)?.[1] || '';
// The ticket in the address the app was opened with. Signed out, the login screen comes first and changes the address.
const START_TICKET = Platform.OS === 'web' ? ticketIn(window.location.pathname) : '';

const TAB_ICONS = {
  Home: ['home', 'home-outline'],
  Routes: ['map', 'map-outline'],
  Tickets: ['reader', 'reader-outline'],
  Notifications: ['notifications', 'notifications-outline'],
  Profile: ['person', 'person-outline'],
};

// ── Bottom tab bar (like Instagram or TikTok), with the "New update ready", install/notifications and "View as" strips above it ──
function RoleTabs() {
  const { userRole } = useAuth();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const isFSE = userRole === 'fse';
  const accent = userRole === 'branch_manager' ? colors.manager : isFSE ? colors.fse : colors.support;
  const barBg = colors.bgElevated;

  return (
    <Tab.Navigator
      tabBar={(props) => (
        <View style={{ backgroundColor: barBg }}>
          <UpdateBar />
          <AppBar />
          <ViewAsBar />
          <BottomTabBar {...props} />
        </View>
      )}
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: accent,
        tabBarInactiveTintColor: colors.textMuted,
        // Web: the default height cut the labels off. `bottom`: an iPhone's home bar, under the installed app.
        tabBarStyle: [{ backgroundColor: barBg, borderTopColor: colors.border }, Platform.OS === 'web' && { height: 62 + bottom, paddingBottom: 8 + bottom }],
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ focused, color, size }) => {
          const [on, off] = TAB_ICONS[route.name] || ['ellipse', 'ellipse-outline'];
          return <Ionicons name={focused ? on : off} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeStack} />
      {isFSE && <Tab.Screen name="Routes" component={RoutesScreen} />}
      {!isFSE && <Tab.Screen name="Tickets" component={TicketsStack} />}
      {/* Portal mode: hidden until the portal sends notifications (its jobs carry no update history yet) */}
      {!isFSE && !PORTAL_URL && <Tab.Screen name="Notifications" component={NotificationsScreen} />}
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

// onRouteChange(name): the current screen's name (App.js shows the web's Web View | Mobile View switch only on Home).
export default function AppNavigator({ onRouteChange }) {
  const navRef = useNavigationContainerRef();
  const report = () => onRouteChange?.(navRef.getCurrentRoute()?.name);
  const { user, userRole, realUser, viewAs, stopViewAs, loading } = useAuth();
  const { colors, isDark } = useTheme();
  const link = useMemo(() => linkingFor(userRole), [userRole]);

  // The phone's notifications follow the person who signed in, not someone a programmer switched to.
  const uid = realUser?.impersonating ? null : realUser?.uid;
  useEffect(() => (uid ? keepPush() : undefined), [uid]);

  // A ticket to open once its person is signed in: from a tapped notification, or from the address when the app
  // started signed out (signed in, the linking above opens it).
  const [wanted, setWanted] = useState('');
  useEffect(() => onOpen((path) => {
    const id = ticketIn(path);
    if (id) { stopViewAs(); setWanted(id); }
  }), []);
  useEffect(() => { if (!loading && !user) setWanted(w => w || START_TICKET); }, [loading]);
  useEffect(() => {
    if (!wanted || !user || viewAs || !navRef.isReady()) return;
    setWanted('');
    navRef.navigate('Main', { screen: 'Home', params: { screen: DETAIL_SCREENS[userRole][0].name, params: { ticketId: wanted }, initial: false } });
  }, [wanted, user, viewAs]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const navTheme = {
    dark: isDark,
    colors: {
      primary: colors.primary,
      background: colors.bg,
      card: colors.bgElevated,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
    fonts: {
      regular: { fontFamily: 'System', fontWeight: '400' },
      medium: { fontFamily: 'System', fontWeight: '500' },
      bold: { fontFamily: 'System', fontWeight: '700' },
      heavy: { fontFamily: 'System', fontWeight: '900' },
    },
  };

  return (
    <NavigationContainer ref={navRef} onReady={report} onStateChange={report} theme={navTheme} linking={link} documentTitle={{ formatter: () => 'Tech Support' }}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : (
          <Stack.Screen name="Main" component={RoleTabs} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
