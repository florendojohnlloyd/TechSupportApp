import 'react-native-gesture-handler';
import React, { useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createDrawerNavigator, DrawerContentScrollView } from '@react-navigation/drawer';
import { ActivityIndicator, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ConfirmModal, HamburgerIcon } from '../components/Animated';
import { ViewAsPicker, ViewAsBar } from '../components/ViewAs';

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

const Drawer = createDrawerNavigator();
const Stack = createNativeStackNavigator();

// Detail screens available per role (registered inside each stack)
const DETAIL_SCREENS = {
  support: [
    { name: 'TicketDetail', component: TicketDetailScreen },
    { name: 'CreateTicket', component: CreateTicketScreen },
  ],
  branch_manager: [
    { name: 'BMTicketDetail', component: BMTicketDetailScreen },
  ],
  fse: [
    { name: 'FSETicketDetail', component: FSETicketDetailScreen },
  ],
};

// ── Home stack (Home + role detail/create screens) ──────────────
function HomeStack() {
  const { userRole } = useAuth();
  const Home = userRole === 'fse' ? FSEHomeScreen : HomeScreen;
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeMain" component={Home} />
      {userRole === 'support' && <Stack.Screen name="CreateTicket" component={CreateTicketScreen} />}
      {userRole === 'fse' && <Stack.Screen name="FSETicketDetail" component={FSETicketDetailScreen} />}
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

const DRAWER_ICONS = {
  Home: ['home', 'home-outline'],
  Routes: ['map', 'map-outline'],
  Tickets: ['reader', 'reader-outline'],
  Notifications: ['notifications', 'notifications-outline'],
  Profile: ['person', 'person-outline'],
};

// ── Custom drawer content (branded, themed) ─────────────────────
function CustomDrawer(props) {
  const { state, navigation } = props;
  const { colors } = useTheme();
  const { user, realUser, userRole, logout, canViewAs, viewAs, stopViewAs } = useAuth();
  const insets = useSafeAreaInsets();
  const [pickerOpen, setPickerOpen] = useState(false);

  const isFSE = userRole === 'fse';
  const accent = userRole === 'branch_manager' ? colors.manager : isFSE ? colors.fse : colors.support;
  const drawerBg = isFSE ? '#0B1120' : colors.bgElevated;
  const border = isFSE ? 'rgba(255,255,255,0.08)' : colors.border;
  const textMain = isFSE ? '#F8FAFC' : colors.text;
  const textMuted = isFSE ? '#94A3B8' : colors.textMuted;

  const initials = (user?.name || 'U').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const roleTitle = { support: 'Support Desk', branch_manager: 'Branch Manager', fse: 'Field Engineer' }[userRole] || '';

  const [logoutVisible, setLogoutVisible] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true); // drawer is open when CustomDrawer is visible

  const confirmLogout = () => setLogoutVisible(true);

  return (
    <View style={{ flex: 1, backgroundColor: drawerBg }}>
      <DrawerContentScrollView {...props} contentContainerStyle={{ paddingTop: 0 }}>
        {/* Header / profile */}
        <View style={[dstyles.profile, { paddingTop: insets.top + 20, borderBottomColor: border }]}>
          {/* Animated X close button */}
          <View style={dstyles.closeRow}>
            <HamburgerIcon
              open={drawerOpen}
              color={textMuted}
              size={26}
              onPress={() => navigation.closeDrawer()}
            />
          </View>
          <View style={[dstyles.avatar, { backgroundColor: accent }]}>
            <Text style={dstyles.avatarText}>{initials}</Text>
          </View>
          <Text style={[dstyles.name, { color: textMain }]}>{user?.name}</Text>
          <Text style={[dstyles.role, { color: textMuted }]}>{roleTitle}</Text>
        </View>

        {/* Nav items */}
        <View style={{ paddingHorizontal: 12, paddingTop: 12 }}>
          {state.routes.map((route, i) => {
            const focused = state.index === i;
            const [on, off] = DRAWER_ICONS[route.name] || ['ellipse', 'ellipse-outline'];
            return (
              <TouchableOpacity
                key={route.key}
                style={[dstyles.item, focused && { backgroundColor: accent + '1A' }]}
                onPress={() => navigation.navigate(route.name)}
                activeOpacity={0.75}
              >
                <Ionicons name={focused ? on : off} size={20} color={focused ? accent : textMuted} />
                <Text style={[dstyles.itemLabel, { color: focused ? accent : textMain }]}>{route.name}</Text>
              </TouchableOpacity>
            );
          })}
          {/* Managers and programmers: see the app as one of their people */}
          {canViewAs && (
            <TouchableOpacity
              style={dstyles.item}
              onPress={() => (viewAs ? (stopViewAs(), navigation.closeDrawer()) : setPickerOpen(true))}
              activeOpacity={0.75}
            >
              <Ionicons name={viewAs ? 'eye-off-outline' : 'eye-outline'} size={20} color={textMuted} />
              <Text style={[dstyles.itemLabel, { color: textMain }]}>{viewAs ? 'Exit View as' : 'View as…'}</Text>
            </TouchableOpacity>
          )}
        </View>
      </DrawerContentScrollView>
      <ViewAsPicker visible={pickerOpen} onClose={() => setPickerOpen(false)} onPicked={() => navigation.closeDrawer()} />

      {/* Logout footer */}
      <TouchableOpacity style={[dstyles.logout, { borderTopColor: border, marginBottom: insets.bottom || 12 }]} onPress={confirmLogout} activeOpacity={0.8}>
        <Ionicons name="log-out-outline" size={20} color="#F87171" />
        <Text style={dstyles.logoutText}>Log Out</Text>
      </TouchableOpacity>

      <ConfirmModal
        visible={logoutVisible}
        title="Log Out"
        message={`Sign out of ${realUser?.name}'s account?`}
        confirmLabel="Log Out"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => { setLogoutVisible(false); logout(); }}
        onCancel={() => setLogoutVisible(false)}
      />
    </View>
  );
}

function RoleDrawer() {
  const { userRole } = useAuth();
  const { colors } = useTheme();
  const isFSE = userRole === 'fse';

  return (
    <Drawer.Navigator
      drawerContent={(props) => <CustomDrawer {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: 'front',
        swipeEdgeWidth: 60,
        drawerStyle: { width: 290 },
        sceneContainerStyle: { backgroundColor: colors.bg },
      }}
    >
      <Drawer.Screen name="Home" component={HomeStack} />
      {isFSE && <Drawer.Screen name="Routes" component={RoutesScreen} />}
      {!isFSE && <Drawer.Screen name="Tickets" component={TicketsStack} />}
      {/* Portal mode: hidden until the portal sends notifications (its jobs carry no update history yet) */}
      {!isFSE && !PORTAL_URL && <Drawer.Screen name="Notifications" component={NotificationsScreen} />}
      <Drawer.Screen name="Profile" component={ProfileScreen} />
    </Drawer.Navigator>
  );
}

export default function AppNavigator() {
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
    <View style={{ flex: 1 }}>
      <NavigationContainer theme={navTheme}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!user ? (
            <Stack.Screen name="Login" component={LoginScreen} />
          ) : (
            <Stack.Screen name="Main" component={RoleDrawer} />
          )}
        </Stack.Navigator>
      </NavigationContainer>
      <ViewAsBar />
    </View>
  );
}

const dstyles = StyleSheet.create({
  profile: { paddingHorizontal: 20, paddingBottom: 20, borderBottomWidth: 1 },
  closeRow: { alignSelf: 'flex-end', marginBottom: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 20 },
  name: { fontSize: 17, fontWeight: '800' },
  role: { fontSize: 13, marginTop: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 12, marginBottom: 4 },
  itemLabel: { fontSize: 15, fontWeight: '600' },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, borderTopWidth: 1, marginTop: 8 },
  logoutText: { color: '#F87171', fontSize: 15, fontWeight: '700' },
});
