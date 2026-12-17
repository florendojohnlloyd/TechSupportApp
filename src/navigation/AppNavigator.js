import 'react-native-gesture-handler';
import React from 'react';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, BottomTabBar } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ViewAsBar } from '../components/ViewAs';
import UpdateBar from '../components/UpdateBar';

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

// Detail screens available per role (registered inside each stack)
const DETAIL_SCREENS = {
  support: [
    { name: 'TicketDetail', component: TicketDetailScreen },
    { name: 'CreateTicket', component: CreateTicketScreen },
  ],
  branch_manager: [
    { name: 'BMTicketDetail', component: BMTicketDetailScreen },
    ...(PORTAL_URL ? [{ name: 'CreateTicket', component: CreateTicketScreen }] : []),
  ],
  fse: [
    { name: 'FSETicketDetail', component: FSETicketDetailScreen },
  ],
};

// ── Home stack (Home + role detail/create screens) ──────────────
// Home opens tickets in its own stack, so Back returns to Home (opened in the Tickets tab, a ticket could be that
// stack's only screen and Back did nothing).
function HomeStack() {
  const { userRole } = useAuth();
  const Home = userRole === 'fse' ? FSEHomeScreen : HomeScreen;
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeMain" component={Home} />
      {(DETAIL_SCREENS[userRole] || []).map(s => (
        <Stack.Screen key={s.name} name={s.name} component={s.component} />
      ))}
    </Stack.Navigator>
  );
}

// ── Tickets stack (list + detail + create) ──────────────────────
function TicketsStack() {
  const { userRole } = useAuth();
  const detailScreens = DETAIL_SCREENS[userRole] || [];
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="TicketsList" component={TicketsScreen} />
      {detailScreens.map(s => (
        <Stack.Screen key={s.name} name={s.name} component={s.component} />
      ))}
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

const TAB_ICONS = {
  Home: ['home', 'home-outline'],
  Routes: ['map', 'map-outline'],
  Tickets: ['reader', 'reader-outline'],
  Notifications: ['notifications', 'notifications-outline'],
  Profile: ['person', 'person-outline'],
};

// ── Bottom tab bar (like Instagram or TikTok), with the "New update ready" and "View as" strips above it ──
function RoleTabs() {
  const { userRole } = useAuth();
  const { colors } = useTheme();
  const isFSE = userRole === 'fse';
  const accent = userRole === 'branch_manager' ? colors.manager : isFSE ? colors.fse : colors.support;
  const barBg = colors.bgElevated;

  return (
    <Tab.Navigator
      tabBar={(props) => (
        <View style={{ backgroundColor: barBg }}>
          <UpdateBar />
          <ViewAsBar />
          <BottomTabBar {...props} />
        </View>
      )}
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: accent,
        tabBarInactiveTintColor: colors.textMuted,
        // Web: no safe-area inset under the bar, so the default height cut the labels off.
        tabBarStyle: [{ backgroundColor: barBg, borderTopColor: colors.border }, Platform.OS === 'web' && { height: 62, paddingBottom: 8 }],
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
  const { user, loading } = useAuth();
  const { colors, isDark } = useTheme();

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
    <NavigationContainer ref={navRef} onReady={report} onStateChange={report} theme={navTheme} linking={linking} documentTitle={{ formatter: () => 'Tech Support' }}>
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
