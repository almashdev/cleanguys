import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Button, Card, H2, Note, P } from '@almash/kit/native-app/ui';
import { HIT, space, type, useTheme } from '@almash/kit/native-app/theme';
import type { Role } from '../api';
import { useSession } from '../app-session';
import { reopenCookies } from '../cookies';
import { Screen } from '../guide-scroll';
import { useGo } from '../nav';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { biometricOn, setBiometric } from '../session';
import { LinkRow, Lined } from '../ui/rows';
import { Title } from '../ui/title';

const WHO: Record<Role, { name: string; screen: string; link: string }> = {
  client: { name: 'Client account', screen: 'AccountSettings', link: 'Your details and delete account' }, crew: { name: 'Crew company', screen: 'CrewSettings', link: 'Company details, payouts and delete account' },
  staff: { name: 'Staff', screen: 'StaffSettings', link: 'Your sign-in' }, fleet: { name: 'Fleet', screen: 'FleetAccount', link: 'Fleet account' }, investor: { name: 'Investor portal', screen: 'InvestorSettings', link: 'Your access' }
};

/** This phone: unlock, alerts, each sign-in it holds (its account page and sign out), help and the policies. */
export function Settings() {
  const { c } = useTheme(); const go = useGo(); const { roles, signOut } = useSession();
  const [bio, setBio] = useState(false); const [lock, setLock] = useState<string | null>(null); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState('');
  useEffect(() => { biometricOn().then(setBio).catch(() => {}); }, []);
  const alerts = roles.includes('client') || roles.includes('crew');
  return (
    <Screen>
      <Title>Settings</Title>
      {roles.map((r) => (
        <Card key={r}>
          <H2>{WHO[r].name}</H2>
          <LinkRow title={WHO[r].link} icon="user" onPress={() => go(WHO[r].screen)} />
          <Button kind="quiet" title="Sign out" busy={busy === r} onPress={async () => { setBusy(r); await signOut(r); setBusy(''); }} />
        </Card>
      ))}
      {roles.length ? (
        <Card>
          <H2>Unlock</H2>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT }}>
            <Text style={{ flex: 1, fontSize: type.body, color: c.text }}>Ask for Face ID or a fingerprint when the app opens</Text>
            <Switch style={{ alignSelf: 'center' }} value={bio} trackColor={{ true: c.ink, false: c.line }} onValueChange={async (v) => { if (await setBiometric(v)) { setBio(v); setLock(null); } else setLock('Face ID or a fingerprint is not set up on this phone.'); }} accessibilityLabel="Unlock with Face ID or fingerprint" />
          </View>
          {lock ? <Note kind="warn">{lock}</Note> : null}
        </Card>
      ) : <Card><P>Sign in to follow jobs, get alerts and lock the app with your face or fingerprint.</P><Button title="Sign in" onPress={() => go('Account')} /></Card>}
      {alerts ? (
        <Card>
          <H2>Phone alerts</H2>
          <P quiet>{roles.includes('crew') ? 'Offers, jobs and payouts reach this phone.' : 'Quotes, jobs and invoices reach this phone.'}</P>
          <Button title="Turn alerts on" busy={busy === 'on'} onPress={async () => { setBusy('on'); const r = await turnOnAlerts().catch(() => ({ ok: false, message: 'Alerts did not turn on. Check your signal and try again.' })); setMsg({ ok: r.ok, text: r.message }); setBusy(''); }} />
          <Button kind="quiet" title="Stop alerts on this phone" busy={busy === 'off'} onPress={async () => { setBusy('off'); await turnOffAlerts().catch(() => {}); setMsg({ ok: true, text: 'Alerts are off for this phone.' }); setBusy(''); }} />
          {msg ? <Note kind={msg.ok ? 'ok' : 'warn'}>{msg.text}</Note> : null}
        </Card>
      ) : null}
      <Card><Lined>{[
        <LinkRow key="help" title="Help" icon="help" onPress={() => go('Contact')} />, <LinkRow key="privacy" title="Privacy" icon="shield" onPress={() => go('Privacy')} />,
        <LinkRow key="choices" title="Privacy choices" icon="settings" onPress={() => { reopenCookies(); }} />, <LinkRow key="terms" title="Terms" icon="folder" onPress={() => go('Terms')} />
      ]}</Lined></Card>
      <P quiet>{`Version ${Constants.expoConfig?.version ?? '1.0.0'}`}</P>
    </Screen>
  );
}
