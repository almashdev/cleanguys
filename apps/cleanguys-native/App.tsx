import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, KeyboardAvoidingView, Platform, View } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, createNavigationContainerRef, StackActions, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { getInitialNotification, getMessaging, onNotificationOpenedApp } from '@react-native-firebase/messaging';
import { ThemeProvider, useTheme } from '@almash/kit/native-app/theme';
import { useAlertTaps, useGlance, useQuickActions } from '@almash/kit/native-app/useGlance';
import { Button, H1, Note, P, Screen, Skeleton } from '@almash/kit/native-app/ui';
import { linkToken, type Meta } from './src/api';
import { SessionCtx, type AppSession } from './src/app-session';
import { brand } from './src/brand';
import { api, clearAll, clearRole, getFunctions, getRoles, lookNow, onLook, saveCrew, saveFunctions, stopLook, unlock, type Role } from './src/session';
import { LookBanner } from './src/look-banner';
import { refreshAlerts } from './src/push';
import { glance } from './src/glance';
import { QUICK } from './src/quick';
import { matchLink } from './src/links';
import { sentBy } from './src/api/client';
import { keepSentBy, visitorId } from './src/local';
import { allLinks, allScreens } from './src/slices';
import { signIns } from './src/screens/AccountTab';
import { forgetMe } from './src/screens/staff/parts';
import { Shell, tabsOf } from './src/shell';
import { jumpToTab, setTabPaths } from './src/tab-jump';
import { viewsFor } from './src/menu';
import { useTopButtons } from './src/top-bar';
import { BAR, appPath } from './src/bar-map';
import { pathFor } from './src/guide-core';
import { BarFrame, BarProvider, type BarConfig } from '@almash/kit/native-app/bar';
import { Overlays } from './src/overlays';
import { SavedLine } from '@almash/kit/native-app/saved-files';
import { askRow } from '@almash/kit/native-app/row-first';
import { ScreenGuard } from '@almash/kit/native-app/problem';

const SITE = 'https://cleanguys.ca';
// the App Store address needs the record's number, which exists only once the owner makes the record; its search finds the app until then
const STORE = Platform.OS === 'android' ? 'https://play.google.com/store/apps/details?id=ca.cleanguys.app' : 'https://apps.apple.com/ca/search?term=CleanGuys';
type Stack = { Home: undefined; Page: { screen: string; params: Record<string, string> } };
const S = createNativeStackNavigator<Stack>();
const nav = createNavigationContainerRef<Stack>();

// Links from emails and texts open the matching screen (slices list their paths); the crew sign-in link is finished in Root.
const linking: LinkingOptions<Stack> = {
  prefixes: [SITE, 'cleanguys://', Linking.createURL('/')],
  getStateFromPath: (path) => {
    if (jumpToTab(`/${path.replace(/^\//, '')}`)) return { routes: [{ name: 'Home' }] };
    const m = matchLink(path, allLinks);
    return m && allScreens[m.screen] ? { routes: [{ name: 'Home' }, { name: 'Page', params: m }] } : { routes: [{ name: 'Home' }] };
  }
};

const taps = { initial: () => getInitialNotification(getMessaging()), opened: (l: (m: { data?: Record<string, unknown> }) => void) => onNotificationOpenedApp(getMessaging(), l) };

const goBack = () => nav.goBack(); const canGoBack = () => nav.isReady() && nav.canGoBack(); // popTo: in this navigator `navigate` would put a second Home on top
const goHome = () => { if (nav.isReady()) nav.dispatch(StackActions.popTo('Home')); };
const openPath = (path: string) => { if (jumpToTab(path)) { goHome(); return; } const m = matchLink(path, allLinks); if (m && allScreens[m.screen] && nav.isReady()) nav.navigate('Page', m); };
const goTo = (screen: string) => { if (nav.isReady()) nav.navigate('Page', { screen, params: {} }); };
/** The site's page an opened screen stands for, for its buttons in the bar. */
const barPath = (p: Stack['Page']) => pathFor({ name: 'Page', params: p }, allLinks, null) || appPath(p.screen);
const STAFF = /^(staff:|\/staff|\/admin|\/app\/Staff)/;

/** A page and its bar keep clear of what the phone keeps for itself at its sides. */
function Sides({ children }: { children: ReactNode }) {
  const { c } = useTheme(); const e = useSafeAreaInsets();
  return <View style={{ flex: 1, backgroundColor: c.bg, paddingLeft: e.left, paddingRight: e.right }}>{children}</View>;
}

function Main({ roles, fns, phone }: { roles: Role[]; fns: string[]; /** The company's line, as the site says it. */ phone: string | null }) {
  const { c, dark } = useTheme(); const [ready, setReady] = useState(false);
  const base = dark ? DarkTheme : DefaultTheme;
  // set while drawing, so a link that started the app already finds the tabs
  useMemo(() => setTabPaths(viewsFor(roles).flatMap((v) => tabsOf(v, fns).map((t) => t.path))), [roles, fns]);
  // a tapped alert and a pick from the icon's menu open their page once the navigation is ready, also when they started the app
  useQuickActions(QuickActions, QUICK, [...roles, ...fns], openPath, ready);
  useAlertTaps(Notifications, taps, openPath, ready);
  const buttons = useTopButtons(goTo);
  const bar: BarConfig = { map: BAR, phone, back: goBack, canGoBack, home: goHome, buttons: (at) => buttons(STAFF.test('tab' in at ? at.tab : at.path)) };
  return (
    <BarProvider bar={bar}>
    <NavigationContainer ref={nav} onReady={() => setReady(true)} linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      {/* iPhone moves a scrolled page for the keyboard itself (guide-scroll); Android draws under it, so the whole window gives way */}
      <KeyboardAvoidingView style={{ flex: 1 }} enabled={Platform.OS === 'android'} behavior="padding">
        <S.Navigator>
          <S.Screen name="Home" options={{ headerShown: false }}>{() => <Shell roles={roles} fns={fns} />}</S.Screen>
          {/* the bar of a page is the kit's, with the page's buttons from bar-map.ts; the title here is what the back menu says */}
          {/* each page has its own place in the stack: without this, a page opened from a page took its place and Back skipped it */}
          <S.Screen name="Page" getId={({ params }) => `${params.screen} ${JSON.stringify(params.params ?? {})}`} options={({ route }) => ({ title: allScreens[route.params.screen]?.title ?? '', headerShown: false })}>
            {({ route }) => { const d = allScreens[route.params.screen]; askRow(route.params.params?.on); return d ? <Sides><BarFrame key={route.params.screen} at={{ path: barPath(route.params) }} title={d.title}><SavedLine /><ScreenGuard><d.Component params={route.params.params} /></ScreenGuard></BarFrame></Sides> : null; }}
          </S.Screen>
        </S.Navigator>
      </KeyboardAvoidingView>
      <Overlays roles={roles} fns={fns} open={openPath} />
    </NavigationContainer>
    </BarProvider>
  );
}

function Root() {
  const { c } = useTheme();
  const [state, setState] = useState<'loading' | 'locked' | 'in' | 'update'>('loading');
  const [roles, setRoles] = useState<Role[]>([]); const [fns, setFns] = useState<string[]>([]); const [meta, setMeta] = useState<Meta | null>(null); const [note, setNote] = useState<string | null>(null);
  // an Admin looks at somebody's account: the app shows that person's portal until the look ends
  const look = useSyncExternalStore(onLook, lookNow); useEffect(() => { goHome(); }, [look]);
  const open = useRef(false); // unlocked since the app came to the front
  const check = useCallback(async () => {
    if (lookNow()) return; // this phone's own sign-ins are asked again after the look
    // the app opens at once on what the phone holds; the server is asked meanwhile, so no signal never means a blank screen
    api.meta().then((m) => { if (m.ok) setMeta(m.data); else if (m.code === 'update_app') setState('update'); }).catch(() => {});
    const held = await getRoles();
    if (held.length && !open.current && !(await unlock())) return setState('locked');
    open.current = true;
    const show = async (list: Role[]) => { setRoles(list); setFns(list.includes('staff') ? await getFunctions() : []); };
    await show(held); setState((s) => (s === 'update' ? s : 'in'));
    // a sign-in the server refuses is dropped; a lost signal or a fault keeps it
    const live: Role[] = [];
    for (const r of held) {
      const probe = signIns().find((x) => x.role === r)?.probe;
      if (!probe || (await probe().catch(() => true))) live.push(r); else await clearRole(r);
    }
    if (live.length !== held.length) { await show(live); setNote('Your sign-in ended. Sign in again to carry on.'); }
    if (live.includes('client') || live.includes('crew')) refreshAlerts().catch(() => {});
  }, []);
  // an alert can start the app behind the Lock Screen (it renews the widget): asking for Face ID or reading the keychain waits for the front
  useEffect(() => {
    if (AppState.currentState !== 'background') { Promise.resolve().then(check); return; }
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') { s.remove(); clearTimeout(t); check(); } });
    // the app can have come to the front before the listener stood
    const t = setTimeout(() => { if (AppState.currentState === 'active') { s.remove(); check(); } }, 0);
    return () => { s.remove(); clearTimeout(t); };
  }, [check]);
  useGlance(glance, [...roles, ...fns].join(), state === 'in');
  // the crew sign-in link from the email opens the app (universal link or app link): finish it with its one-use token
  useEffect(() => {
    const finish = async (url: string | null) => {
      // a friend's or a referral partner's link: its code waits on this phone for the quote form, whatever page is opened first
      const by = sentBy(url); if (by.ref || by.friend) await keepSentBy(by);
      const t = url ? linkToken(url) : null; if (!t) return;
      const r = await api.crewFinish(t, await visitorId());
      if (!r.ok) { setNote(r.error); return; }
      await saveCrew(r.data.token); setNote(null); check();
    };
    Linking.getInitialURL().then(finish).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => { finish(e.url); });
    return () => sub.remove();
  }, [check]);
  // coming back from the background asks for Face ID or fingerprint again, when it is on and someone is signed in. The
  // phone's own unlock sheet only makes the app inactive, so it never asks about itself.
  useEffect(() => {
    if (state !== 'in' || !roles.length) return;
    let away = false;
    const s = AppState.addEventListener('change', (a) => {
      if (a === 'background') away = true;
      else if (a === 'active' && away) { away = false; unlock().then((ok) => { if (!ok) { open.current = false; setState('locked'); } }); }
    });
    return () => s.remove();
  }, [state, roles.length]);
  const session = useMemo<AppSession>(() => look ? { roles: [look.role], fns: [], meta, refresh: check, signOut: stopLook } : ({
    roles, fns, meta, refresh: check,
    signOut: async (r) => {
      if (r === 'client') await api.signOut(); else if (r === 'crew') await api.crewSignOut();
      if (r === 'staff') { forgetMe(); await saveFunctions([]); }
      await clearRole(r); await check();
    }
  }), [roles, fns, meta, check, look]);
  if (state === 'loading') return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Screen><Skeleton lines={4} /></Screen></SafeAreaView>;
  if (state === 'update') return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Screen><H1>Update CleanGuys</H1><P>This version is too old to work with the site. The new one takes a minute.</P><Button title="Open the store" onPress={() => Linking.openURL(STORE)} /></Screen></SafeAreaView>;
  if (state === 'locked') return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Screen><H1>CleanGuys is locked</H1><Button title="Unlock" onPress={check} /><Button kind="quiet" title="Sign out" onPress={async () => { await clearAll(); forgetMe(); check(); }} /></Screen></SafeAreaView>;
  return (
    <SessionCtx.Provider value={session}>
      {note ? <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: c.card, padding: 16, gap: 8 }}><Note kind="bad">{note}</Note><Button kind="quiet" title="Close" onPress={() => setNote(null)} /></SafeAreaView> : null}
      {look ? <LookBanner look={look} /> : null}
      <Main roles={session.roles} fns={session.fns} phone={meta?.phone || null} />
    </SessionCtx.Provider>
  );
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider theme={brand}><StatusBar style="auto" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
