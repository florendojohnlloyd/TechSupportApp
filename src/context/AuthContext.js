import React, { createContext, useState, useContext, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PORTAL_URL, portalFetch, setSessionEndedHandler, roleLabelOf, hasSchedulerAccess } from '../utils/portal';

const AuthContext = createContext({});

const PROFILE_KEY = '@techsupport_profile_overrides';
const DUTY_KEY = '@techsupport_duty_status';

// Demo users
const DEMO_USERS = [
  { uid: '1', email: 'support@demo.com', password: 'demo123', name: 'Maria Santos', role: 'support' },
  { uid: '2', email: 'manager@demo.com', password: 'demo123', name: 'Jose Reyes', role: 'branch_manager' },
  { uid: '3', email: 'fse@demo.com', password: 'demo123', name: 'Juan dela Cruz', role: 'fse' },
];

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [loading] = useState(false);
  const [overrides, setOverrides] = useState({});
  const [dutyStatus, setDutyStatus] = useState('on_duty'); // on_duty | on_break | off_duty
  const [sessionNotice, setSessionNotice] = useState('');
  // "View as" (portal mode, Branch Managers and programmers): { staffId, name, role, roleLabel } of the
  // person whose screens are shown. View only: TicketContext refuses every change while it is set.
  const [viewAs, setViewAs] = useState(null);

  // The portal ended the session (over an hour unused, or access changed): back to the login screen.
  useEffect(() => {
    setSessionEndedHandler(() => {
      setViewAs(null);
      setUser(null);
      setUserRole(null);
      setSessionNotice('Your session ended. Please sign in again.');
    });
  }, []);

  // Load any saved profile edits + duty status
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(PROFILE_KEY);
        if (raw) setOverrides(JSON.parse(raw));
        const duty = await AsyncStorage.getItem(DUTY_KEY);
        if (duty === 'on_duty' || duty === 'on_break' || duty === 'off_duty') setDutyStatus(duty);
      } catch (e) {
        // ignore
      }
    })();
  }, []);

  const updateDutyStatus = async (next) => {
    setDutyStatus(next);
    try {
      await AsyncStorage.setItem(DUTY_KEY, next);
    } catch (e) {
      // ignore
    }
  };

  const login = async (email, password) => {
    if (PORTAL_URL) {
      // The portal says which screens a person gets (/api/scheduler/team): job editors are Branch
      // Managers, Hotline Staff and Service Coordinators are Support, everyone else works in the field.
      try {
        const { user: pu } = await portalFetch('/api/auth/login', { method: 'POST', body: { email, password } });
        if (!hasSchedulerAccess(pu)) {
          // Other departments' accounts: don't leave a portal session on the phone.
          portalFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
          return { success: false, message: 'This app is for the Support Scheduler team. Ask your Scheduler admin for access.' };
        }
        let me = null;
        try {
          ({ me } = await portalFetch('/api/scheduler/team'));
        } catch (e) {
          if (e.data?.noAccess) {
            portalFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
            return { success: false, message: e.message };
          }
          if (e.sessionEnded) throw e;
          // A portal without /team yet (older deploy): the field view, as before.
        }
        const appRole = ['support', 'branch_manager', 'fse'].includes(me?.appRole) ? me.appRole : 'fse';
        const roleLabel = appRole === 'support' && me?.hotline ? 'Hotline Support' : roleLabelOf(pu);
        const uid = pu?.email || email;
        setUser({ uid, email: uid, name: pu?.fullName || uid, role: appRole, roleLabel, staffId: me?.staffId || null, ...(overrides[uid] || {}) });
        setUserRole(appRole);
        setSessionNotice('');
        return { success: true };
      } catch (e) {
        if (e.data?.newPasswordRequired) {
          return { success: false, message: `First sign-in: set your own password on the portal website (${PORTAL_URL}/login), then sign in here.` };
        }
        return { success: false, message: e.message };
      }
    }
    const found = DEMO_USERS.find(
      u => u.email.toLowerCase() === email.toLowerCase() && u.password === password
    );
    if (found) {
      const { password: _, ...userData } = found;
      const ov = overrides[found.uid] || {};
      setUser({ ...userData, ...ov });
      setUserRole(found.role);
      return { success: true };
    }
    return { success: false, message: 'Invalid email or password.' };
  };

  const logout = () => {
    if (PORTAL_URL) portalFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setViewAs(null);
    setUser(null);
    setUserRole(null);
  };

  const canViewAs = !!PORTAL_URL && userRole === 'branch_manager';
  const startViewAs = (person) => { if (canViewAs) setViewAs(person); };
  const stopViewAs = () => setViewAs(null);
  // While viewing as someone, every screen gets that person's name, role and jobs.
  const shownUser = user && viewAs
    ? { ...user, name: viewAs.name, role: viewAs.role, roleLabel: viewAs.roleLabel, staffId: viewAs.staffId }
    : user;

  // Update editable profile fields (name, email, phone) and persist per-uid
  const updateProfile = async (updates) => {
    if (!user || viewAs) return;
    const next = { ...user, ...updates };
    setUser(next);
    const nextOverrides = {
      ...overrides,
      [user.uid]: { ...(overrides[user.uid] || {}), ...updates },
    };
    setOverrides(nextOverrides);
    try {
      await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(nextOverrides));
    } catch (e) {
      // ignore persistence failure
    }
  };

  return (
    <AuthContext.Provider value={{
      user: shownUser, userRole: viewAs ? viewAs.role : userRole, realUser: user,
      viewAs, canViewAs, startViewAs, stopViewAs,
      loading, login, logout, updateProfile, dutyStatus, updateDutyStatus, sessionNotice,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
