import React, { createContext, useState, useContext, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PORTAL_URL, IS_WEB, portalFetch, setSessionEndedHandler, roleLabelOf, hasSchedulerAccess } from '../utils/portal';

const AuthContext = createContext({});

const PROFILE_KEY = '@techsupport_profile_overrides';
const DUTY_KEY = '@techsupport_duty_status';
// Portal mode: who is signed in ({ base, baseLabel, me }), never the password. The portal's own
// session cookie is what lets them in; this only lets the app reopen on their screens.
const SESSION_KEY = '@techsupport_signed_in';

// Demo users
const DEMO_USERS = [
  { uid: '1', email: 'support@demo.com', password: 'demo123', name: 'Maria Santos', role: 'support' },
  { uid: '2', email: 'manager@demo.com', password: 'demo123', name: 'Jose Reyes', role: 'branch_manager' },
  { uid: '3', email: 'fse@demo.com', password: 'demo123', name: 'Juan dela Cruz', role: 'fse' },
];

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [loading, setLoading] = useState(!!PORTAL_URL); // portal mode: until the saved sign-in is checked
  const [overrides, setOverrides] = useState({});
  const [dutyStatus, setDutyStatus] = useState('on_duty'); // on_duty | on_break | off_duty
  const [sessionNotice, setSessionNotice] = useState('');
  // "View as" (portal mode, Branch Managers and programmers): { staffId, name, role, roleLabel } of the
  // person whose screens are shown. View only: TicketContext refuses every change while it is set.
  const [viewAs, setViewAs] = useState(null);

  // The portal ended the session (over an hour unused, or access changed): back to the login screen.
  useEffect(() => {
    setSessionEndedHandler(() => {
      AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
      setViewAs(null);
      setUser(null);
      setUserRole(null);
      setSessionNotice('Your session ended. Please sign in again.');
      // Inside the portal: its own login page, as an ended portal session does everywhere else.
      if (IS_WEB) window.location.assign('/login?reason=timeout');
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

  // Signed in to the portal: the screens follow the portal's answer from /api/scheduler/team (me).
  const startSession = (base, baseLabel, me, ov = overrides, save = true) => {
    const appRole = ['support', 'branch_manager', 'fse'].includes(me?.appRole) ? me.appRole : 'fse';
    const roleLabel = appRole === 'support' && me?.hotline ? 'Hotline Support' : baseLabel;
    // canCloseCase: a job editor with a NetSuite close token (the web shows them 🔒 Close Case); canAddReports: may add
    // internal reports to their tickets' cases (the web Report panel's Add report, portal #149)
    setUser({ ...base, role: appRole, roleLabel, staffId: me?.staffId || null, canCloseCase: !!me?.canCloseCase, canAddReports: !!me?.canAddReports, impersonating: !!me?.impersonating, ...(ov[base.uid] || {}) });
    setUserRole(appRole);
    setSessionNotice('');
    if (save) AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ base, baseLabel, me })).catch(() => {});
  };

  // Stay signed in (portal mode): on opening, ask the portal whether the saved session still lives.
  // Its rules decide (60 minutes unused ends it); a 401 goes back to the login screen with a notice.
  // Web (served by the portal at /fse): the portal's own sign-in decides who this is, saved or not, so someone
  // signed in to the portal goes straight in, and a sign-in saved in this browser for someone else is never reused.
  useEffect(() => {
    if (!PORTAL_URL) return;
    (async () => {
      try {
        const saved = JSON.parse((await AsyncStorage.getItem(SESSION_KEY)) || 'null');
        if (!saved?.base && !IS_WEB) return;
        const ov = JSON.parse((await AsyncStorage.getItem(PROFILE_KEY)) || '{}');
        try {
          const { me } = await portalFetch('/api/scheduler/team?me=1'); // who and which screens, not the tickets
          if (!IS_WEB) return startSession(saved.base, saved.baseLabel, me, ov);
          // shortcut: a portal whose /team has no me.email yet: only the same name as the saved sign-in gets in.
          const uid = me?.email || (saved?.base?.name && saved.base.name === me?.name ? saved.base.uid : '');
          if (!uid) return;
          const same = saved?.base?.uid === uid;
          startSession(same ? saved.base : { uid, email: uid, name: me.name || uid }, same ? saved.baseLabel : roleLabelOf(null, me.role), me, ov);
        } catch (e) {
          if (e.sessionEnded) {
            if (!saved?.base) setSessionNotice(''); // not signed in to the portal: just the login screen
            return; // otherwise the session-ended handler already shows "Your session ended…"
          }
          if (e.data?.noAccess) {
            AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
            setSessionNotice(e.message);
            return;
          }
          // No signal, or the portal is down or waking up: open on the last screens; the portal
          // checks the session again on the next call. Not on the web: the saved sign-in may be someone else's.
          if (IS_WEB) setSessionNotice(`${e.message} Reload the page to try again.`);
          else if (saved?.base) startSession(saved.base, saved.baseLabel, saved.me, ov, false);
        }
      } catch {
        // unreadable saved sign-in: show the login screen
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // The portal signed the person in (login or set-password). It says which screens they get (/api/scheduler/team):
  // job editors are Branch Managers, Hotline Staff and Service Coordinators are Support, everyone else works in the field.
  const finishSignIn = async (pu, email) => {
    // /team checks Scheduler access as the web does. The login answer's access is the login token's only:
    // Scheduler access approved for an account that already had a portal login is not in it.
    let me = null, denied = '';
    try {
      ({ me } = await portalFetch('/api/scheduler/team?me=1'));
    } catch (e) {
      if (e.sessionEnded) throw e;
      if (e.data?.noAccess) denied = e.message;
      // A portal without /team yet (older deploy): the login token decides; the field view, as before.
      else if (!hasSchedulerAccess(pu)) denied = 'This app is for the Support Scheduler team. Ask your Scheduler admin for access.';
    }
    if (denied) {
      // Other departments' accounts: don't leave a portal session on the phone. On the web it is their whole
      // portal sign-in, used by their other modules: leave it.
      if (!IS_WEB) portalFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      return { success: false, message: denied };
    }
    const uid = pu?.email || email;
    startSession({ uid, email: uid, name: pu?.fullName || uid }, roleLabelOf(pu, me?.role), me);
    return { success: true };
  };

  const login = async (email, password) => {
    if (PORTAL_URL) {
      try {
        const { user: pu } = await portalFetch('/api/auth/login', { method: 'POST', body: { email, password } });
        return await finishSignIn(pu, email);
      } catch (e) {
        if (e.data?.newPasswordRequired) {
          // A first sign-in or an admin password reset (portal #198): the login screen asks for a new password,
          // as the web's login page does. Kept as the portal gave it, for /api/auth/set-password.
          const { session, rdsUser, defaultPassword, ticket } = e.data;
          return { success: false, pwStep: { email: e.data.email || email, session, rdsUser, defaultPassword, ticket } };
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

  // The new password for the login's pwStep. The portal saves it and signs the person in (session cookies).
  // retry: only a password the portal refused (400) or no signal can be tried again on the same step;
  // anything else (step expired, or the password is saved but the sign-in did not finish) goes back to sign-in.
  const saveNewPassword = async (step, newPassword) => {
    try {
      const { user: pu } = await portalFetch('/api/auth/set-password', { method: 'POST', body: { ...step, newPassword } });
      return await finishSignIn(pu, step.email);
    } catch (e) {
      return { success: false, message: e.message, retry: e.status === 400 || !!e.offline };
    }
  };

  const logout = () => {
    // On the web this signs out of the whole portal (one sign-in): then its login page, as the portal's own Logout.
    if (PORTAL_URL) portalFetch('/api/auth/logout', { method: 'POST' }).catch(() => {}).finally(() => { if (IS_WEB) window.location.assign('/login'); });
    AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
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
      loading, login, saveNewPassword, logout, updateProfile, dutyStatus, updateDutyStatus, sessionNotice,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
