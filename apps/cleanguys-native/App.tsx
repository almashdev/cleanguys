import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { createNavigationContainerRef, NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { getInitialNotification, getMessaging, onNotificationOpenedApp } from '@react-native-firebase/messaging';
import { ThemeProvider, useTheme } from '@almash/kit/native-app/theme';
import { Frame } from '@almash/kit/native-app/Layout';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { PortalShell } from '@almash/kit/native-app/PortalShell';
import { useAlertTaps, useGlance, useQuickActions } from '@almash/kit/native-app/useGlance';
import { Button, H1, Note, Screen, Skeleton } from '@almash/kit/native-app/ui';
import { linkToken, type Meta } from './src/api';
import { brand } from './src/brand';
import { api, clearAll, clearRole, getFunctions, getRoles, saveCrew, unlock, type Role } from './src/session';
import { refreshAlerts } from './src/push';
import { glance } from './src/glance';
import { QUICK } from './src/quick';
import { matchLink } from './src/links';
import { allAuth, allLinks, allPortals, allScreens } from './src/slices';
import { AccountTab } from './src/screens/AccountTab';
import { Overlays } from './src/overlays';
import { clientAuth, crewAuth } from './src/screens/SignIn';

const SITE = 'https://cleanguys.ca';
type Stack = { Home: undefined; Page: { screen: string; params: Record<string, string> } };
const S = createNativeStackNavigator<Stack>();
const methods = [clientAuth, crewAuth, ...allAuth];

// Links from emails and texts open the matching screen (slices list their paths); the crew sign-in link is finished in Root.
const linking: LinkingOptions<Stack> = {
  prefixes: [SITE, 'cleanguys://', Linking.createURL('/')],
  getStateFromPath: (path) => {
    const m = matchLink(path, allLinks);
    return m && allScreens[m.screen] ? { routes: [{ name: 'Home' }, { name: 'Page', params: m }] } : { routes: [{ name: 'Home' }] };
  }
};

const nav = createNavigationContainerRef<Stack>();
const openPath = (path: string) => { const m = matchLink(path, allLinks); if (m && allScreens[m.screen] && nav.isReady()) nav.navigate('Page', m); };
const taps = { initial: () => getInitialNotification(getMessaging()), opened: (l: (m: { data?: Record<string, unknown> }) => void) => onNotificationOpenedApp(getMessaging(), l) };

function Main({ roles, fns, meta, refresh }: { roles: Role[]; fns: string[]; meta: Meta | null; refresh: () => void }) {
  const { c, dark } = useTheme(); const [ready, setReady] = useState(false);
  useQuickActions(QuickActions, QUICK, [...roles, ...fns], openPath, ready);
  useAlertTaps(Notifications, taps, openPath, ready);
  const base = dark ? DarkTheme : DefaultTheme;
  // the Account tab closes the public portal: sign in, settings, sign out
  const portals = allPortals.map((p) => p.id === 'public' ? { ...p, tabs: [...p.tabs, { id: 'account', label: roles.length ? 'Account' : 'Sign in', render: () => <AccountTab methods={methods} roles={roles} meta={meta} onSignedIn={refresh} signOut={async (r) => { if (r === 'client') await api.signOut(); else if (r === 'crew') await api.crewSignOut(); await clearRole(r); refresh(); }} /> }] } : p);
  return (
    <NavigationContainer ref={nav} onReady={() => setReady(true)} linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <S.Navigator screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>}>
        <S.Screen name="Home" options={{ headerShown: false }}>{() => <Frame><PortalShell portals={portals} roles={[...roles, ...fns]} /></Frame>}</S.Screen>
        <S.Screen name="Page" options={({ route }) => ({ title: allScreens[route.params.screen]?.title ?? '' })}>
          {({ route }) => { const d = allScreens[route.params.screen]; return d ? <Frame><d.Component params={route.params.params} /></Frame> : null; }}
        </S.Screen>
      </S.Navigator>
      <Overlays roles={roles} fns={fns} />
    </NavigationContainer>
  );
}

function Root() {
  const [state, setState] = useState<'loading' | 'locked' | 'in' | 'update'>('loading');
  const [roles, setRoles] = useState<Role[]>([]); const [fns, setFns] = useState<string[]>([]); const [meta, setMeta] = useState<Meta | null>(null); const [note, setNote] = useState<string | null>(null);
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    if (m.ok) setMeta(m.data);
    const held = await getRoles();
    if (held.length && !(await unlock())) return setState('locked');
    // a sign-in the server no longer accepts is dropped; the public pages stay open either way
    const live: Role[] = [];
    for (const r of held) {
      const probe = methods.find((x) => x.role === r)?.probe;
      if (!probe || (await probe())) live.push(r); else await clearRole(r);
    }
    setRoles(live); setFns(live.includes('staff') ? await getFunctions() : []); setState('in');
    if (live.includes('client') || live.includes('crew')) refreshAlerts().catch(() => {});
  }, []);
  // an alert can start the app behind the Lock Screen (it renews the widget): asking for Face ID or reading the keychain waits for the front
  useEffect(() => {
    if (AppState.currentState !== 'background') { Promise.resolve().then(check); return; }
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') { s.remove(); check(); } });
    return () => s.remove();
  }, [check]);
  useGlance(glance, [...roles, ...fns].join(), state === 'in');
  // the crew sign-in link from the email opens the app (universal link or app link): finish it with its one-use token
  useEffect(() => {
    const finish = async (url: string | null) => {
      const t = url ? linkToken(url) : null; if (!t) return;
      const r = await api.crewFinish(t);
      if (!r.ok) { setNote(r.error); return; }
      await saveCrew(r.data.token); setNote(null); check();
    };
    Linking.getInitialURL().then(finish).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => { finish(e.url); });
    return () => sub.remove();
  }, [check]);
  // coming back to the app asks for Face ID or fingerprint again, when it is on and someone is signed in
  useEffect(() => {
    if (state !== 'in' || !roles.length) return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state, roles.length]);
  if (state === 'loading') return <Screen><Skeleton lines={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update CleanGuys</H1><Button title="Open the store" onPress={() => Linking.openURL(`${SITE}/app`)} /></Screen>;
  if (state === 'locked') return <Screen><H1>CleanGuys is locked</H1><Button title="Unlock" onPress={check} /><Button kind="quiet" title="Sign out" onPress={async () => { await clearAll(); check(); }} /></Screen>;
  return <>{note ? <Screen scroll={false}><Note kind="bad">{note}</Note></Screen> : null}<Main roles={roles} fns={fns} meta={meta} refresh={check} /></>;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider theme={brand}><StatusBar style="auto" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
