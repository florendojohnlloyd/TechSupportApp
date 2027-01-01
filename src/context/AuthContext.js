import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PORTAL_URL, IS_WEB, OWN_DEVICE, portalFetch, setIdleMs, setSessionEndedHandler, roleLabelOf, hasSchedulerAccess } from '../utils/portal';
import { forgetPush } from '../utils/pwa';
import { within } from '../utils/location';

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

  // The portal ended the session (unused past the person's limit, or access changed): back to the login screen.
  useEffect(() => {
    setSessionEndedHandler(() => {
      AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
      setViewAs(null);
      setUser(null);
      setUserRole(null);
      setSessionNotice('Your session ended. Please sign in again.');
      // In a browser tab, inside the portal: its own login page, as an ended portal session does everywhere else.
      if (!OWN_DEVICE) window.location.assign('/login?reason=timeout');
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
    setIdleMs(me?.idleMs);
    // canCloseCase: a job editor with a NetSuite close token (the web shows them 🔒 Close Case); canAddReports: may add
    // internal reports to their tickets' cases (the web Report panel's Add report, portal #149). viewOnly, editBranchIds
    // (null = any): what they may change; the portal checks each save itself.
    setUser({ ...base, role: appRole, roleLabel, staffId: me?.staffId || null, canCloseCase: !!me?.canCloseCase, canAddReports: !!me?.canAddReports, viewOnly: !!me?.viewOnly, editBranchIds: me?.editBranchIds || null, impersonating: !!me?.impersonating, ...(ov[base.uid] || {}) });
    setUserRole(appRole);
    setSessionNotice('');
    if (save) AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ base, baseLabel, me })).catch(() => {});
  };

  // Stay signed in (portal mode): on opening, ask the portal whether the saved session still lives.
  // Its rules decide (unused past the limit ends it); a 401 goes back to the login screen with a notice.
  // Web (served by the portal at /fse): the portal's own sign-in decides who this is, saved or not, so someone
  // signed in to the portal goes straight in, and a sign-in saved in this browser for someone else is never reused.
  // The installed web app opens on a saved sign-in only, as phones do: a sign-out without signal stays one.
  useEffect(() => {
    if (!PORTAL_URL) return;
    (async () => {
      try {
        const saved = JSON.parse((await AsyncStorage.getItem(SESSION_KEY)) || 'null');
        if (!saved?.base && OWN_DEVICE) return;
        const ov = JSON.parse((await AsyncStorage.getItem(PROFILE_KEY)) || '{}');
        // The saved person's limit. A browser tab's saved sign-in can be somebody else's: there the portal decides first, so
        // an hour unused does not sign out somebody who has 12.
        setIdleMs(OWN_DEVICE ? saved.me?.idleMs : Infinity);
        try {
          // Who and which screens, not the tickets. An own device does not wait long: it can open without the answer.
          const { me } = await portalFetch('/api/scheduler/team?me=1', OWN_DEVICE ? { limit: 10000 } : {});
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
          // checks the session again on the next call. Not in a browser tab: the saved sign-in may be someone else's.
          if (OWN_DEVICE) startSession(saved.base, saved.baseLabel, saved.me, ov, false);
          else setSessionNotice(`${e.message} Reload the page to try again.`);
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
      // No answer says nothing about the person: without it a manager would get the field screens.
      if (e.sessionEnded || e.offline || e.status >= 500) throw e;
      if (e.data?.noAccess) denied = e.message;
      // A portal without /team yet (older deploy): the login token decides; the field view, as before.
      else if (!hasSchedulerAccess(pu)) denied = 'This app is for the Support Scheduler team. Ask your Scheduler admin for access.';
    }
    if (denied) {
      // Other departments' accounts: don't leave a portal session on the phone. In a browser tab it is their whole
      // portal sign-in, used by their other modules: leave it.
      if (OWN_DEVICE) portalFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      return { success: false, message: denied };
    }
    const uid = pu?.email || email;
    startSession({ uid, email: uid, name: pu?.fullName || uid }, roleLabelOf(pu, me?.role), me);
    return { success: true };
  };

  // A sign-out on its way would take the cookies of a new sign-in with it.
  const signingOut = useRef(null);

  const login = async (email, password) => {
    if (PORTAL_URL) {
      try {
        await signingOut.current;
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
    let saved = false;
    try {
      const { user: pu } = await portalFetch('/api/auth/set-password', { method: 'POST', body: { ...step, newPassword } });
      saved = true;
      return await finishSignIn(pu, step.email);
    } catch (e) {
      if (saved) return { success: false, message: `Your new password is saved: sign in with it. ${e.message}` };
      return { success: false, message: e.message, retry: e.status === 400 || !!e.offline };
    }
  };

  const logout = () => {
    // No more notifications for this person here: first, as the portal must still know who asks.
    // On the web this signs out of the whole portal (one sign-in): a browser tab then goes to its login page, as the portal's own Logout.
    if (PORTAL_URL) {
      signingOut.current = within(forgetPush(), 10000).catch(() => {})
        .then(() => portalFetch('/api/auth/logout', { method: 'POST', limit: 15000 })).catch(() => {})
        .finally(() => { if (!OWN_DEVICE) window.location.assign('/login'); });
    }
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
