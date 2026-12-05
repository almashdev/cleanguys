import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions, type NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { linkToken, type Meta } from './src/api';
import { ThemeProvider, useTheme, Screen, H1, Button, Skeleton, Note } from './src/ui';
import { api, clearAll, getRole, saveCrew, unlock, type Role } from './src/session';
import { refreshAlerts } from './src/push';
import { SignIn } from './src/screens/SignIn';
import { Book } from './src/screens/Book';
import { Jobs } from './src/screens/Jobs';
import { Job } from './src/screens/Job';
import { CrewHomeScreen } from './src/screens/CrewHome';
import { CrewJobs } from './src/screens/CrewJobs';
import { CrewJob } from './src/screens/CrewJob';
import { Settings } from './src/screens/Settings';

const SITE = 'https://cleanguys.ca';
type ClientTabs = { Quote: undefined; Jobs: undefined; Settings: undefined };
type CrewTabs = { Today: undefined; CrewJobs: undefined; Settings: undefined };
type Stack = { ClientTabs: NavigatorScreenParams<ClientTabs> | undefined; CrewTabs: NavigatorScreenParams<CrewTabs> | undefined; Job: { id: string }; CrewJob: { id: string } };
const S = createNativeStackNavigator<Stack>();
const CT = createBottomTabNavigator<ClientTabs>();
const WT = createBottomTabNavigator<CrewTabs>();
// Links from emails and texts open the matching screen; the crew sign-in link is finished in Root (it carries a one-use token).
const linking: LinkingOptions<Stack> = { prefixes: [SITE, 'cleanguys://', Linking.createURL('/')], config: { screens: { Job: 'account/jobs/:id', CrewJob: 'subcontractor/jobs/:id', ClientTabs: { screens: { Quote: 'quote', Jobs: 'account' } }, CrewTabs: { screens: { Today: 'subcontractor', CrewJobs: 'subcontractor/jobs' } } } } };

function Main({ role, meta, signedOut }: { role: Role; meta: Meta | null; signedOut: () => void }) {
  const { c } = useTheme();
  const dark = c.bg === '#0C1514';
  const signOut = async () => { if (role === 'client') await api.signOut(); else await api.crewSignOut(); await clearAll(); signedOut(); };
  const open = (path: string) => WebBrowser.openBrowserAsync(`${SITE}${path}`);
  return (
    <NavigationContainer linking={linking} theme={{ ...(dark ? DarkTheme : DefaultTheme), colors: { ...(dark ? DarkTheme : DefaultTheme).colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <S.Navigator>
        {role === 'client' ? (
          <S.Screen name="ClientTabs" options={{ headerShown: false }}>{({ navigation }) => (
            <CT.Navigator screenOptions={{ tabBarActiveTintColor: c.ink, tabBarLabelStyle: { fontSize: 12 } }}>
              <CT.Screen name="Quote" options={{ title: 'Get a quote' }}>{() => <Book meta={meta} done={() => navigation.navigate('ClientTabs', { screen: 'Jobs' })} />}</CT.Screen>
              <CT.Screen name="Jobs" options={{ title: 'My jobs' }}>{() => <Jobs openJob={(id) => navigation.navigate('Job', { id })} openSite={open} />}</CT.Screen>
              <CT.Screen name="Settings" options={{ title: 'Settings' }}>{() => <Settings meta={meta} role="client" signOut={signOut} />}</CT.Screen>
            </CT.Navigator>
          )}</S.Screen>
        ) : (
          <S.Screen name="CrewTabs" options={{ headerShown: false }}>{({ navigation }) => (
            <WT.Navigator screenOptions={{ tabBarActiveTintColor: c.ink, tabBarLabelStyle: { fontSize: 12 } }}>
              <WT.Screen name="Today" options={{ title: 'Today' }}>{() => <CrewHomeScreen openJob={(id) => navigation.navigate('CrewJob', { id })} />}</WT.Screen>
              <WT.Screen name="CrewJobs" options={{ title: 'Jobs' }}>{() => <CrewJobs openJob={(id) => navigation.navigate('CrewJob', { id })} />}</WT.Screen>
              <WT.Screen name="Settings" options={{ title: 'Settings' }}>{() => <Settings meta={meta} role="crew" signOut={signOut} />}</WT.Screen>
            </WT.Navigator>
          )}</S.Screen>
        )}
        <S.Screen name="Job" options={{ title: 'Job' }}>{({ route }) => <Job id={route.params.id} />}</S.Screen>
        <S.Screen name="CrewJob" options={{ title: 'Job' }}>{({ route }) => <CrewJob id={route.params.id} site={SITE} />}</S.Screen>
      </S.Navigator>
    </NavigationContainer>
  );
}

function Root() {
  const [state, setState] = useState<'loading' | 'out' | 'locked' | 'in' | 'update'>('loading');
  const [role, setRole] = useState<Role | null>(null); const [meta, setMeta] = useState<Meta | null>(null); const [note, setNote] = useState<string | null>(null);
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    if (m.ok) setMeta(m.data);
    const r = await getRole();
    if (!r) return setState('out');
    if (!(await unlock())) return setState('locked');
    const probe = r === 'client' ? await api.me() : await api.crewHome();
    if (!probe.ok && probe.code === 'auth') { await clearAll(); return setState('out'); }
    setRole(r); setState('in'); refreshAlerts().catch(() => {});
  }, []);
  useEffect(() => { Promise.resolve().then(check); }, [check]);
  // the crew sign-in link from the email opens the app (universal link or app link): finish it with its one-use token
  useEffect(() => {
    const finish = async (url: string | null) => {
      const t = url ? linkToken(url) : null; if (!t) return;
      const r = await api.crewFinish(t);
      if (!r.ok) { setNote(r.error); setState('out'); return; }
      await saveCrew(r.data.token); setNote(null); check();
    };
    Linking.getInitialURL().then(finish).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => { finish(e.url); });
    return () => sub.remove();
  }, [check]);
  // coming back to the app asks for Face ID or fingerprint again, when it is on
  useEffect(() => {
    if (state !== 'in') return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state]);
  if (state === 'loading') return <Screen><Skeleton rows={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update CleanGuys</H1><Button title="Open the store" onPress={() => Linking.openURL(`${SITE}/app`)} /></Screen>;
  if (state === 'out') return <>{note ? <Screen><Note kind="bad">{note}</Note></Screen> : null}<SignIn onDone={check} site={SITE} /></>;
  if (state === 'locked') return <Screen><H1>CleanGuys is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  return <Main role={role ?? 'client'} meta={meta} signedOut={() => setState('out')} />;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider><StatusBar style="auto" /><Root /></ThemeProvider></SafeAreaProvider>;
}
