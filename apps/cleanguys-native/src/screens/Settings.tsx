import { useEffect, useState } from 'react';
import { Linking, ScrollView, Switch, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import type { Meta } from '../api';
import { biometricOn, setBiometric } from '../session';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, H1, Note, P, Screen, useTheme } from '../ui';
import { space } from '../theme';

/** Unlock, help and legal links, the account page on the site (notification choices and deleting the account), sign out. */
export function Settings({ meta, role, signOut }: { meta: Meta | null; role: 'client' | 'crew'; signOut: () => Promise<void> }) {
  const { c } = useTheme();
  const [bio, setBio] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { biometricOn().then(setBio); }, []);
  const site = meta?.site ?? 'https://cleanguys.ca';
  return (
    <ScrollView>
      <Screen>
        <H1>Settings</H1>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
            <Text style={{ flex: 1, fontSize: 16, color: c.text }}>Unlock with Face ID or fingerprint</Text>
            <Switch value={bio} onValueChange={async (v) => { if (await setBiometric(v)) setBio(v); else setMsg('Face ID or a fingerprint is not set up on this phone.'); }} accessibilityLabel="Unlock with Face ID or fingerprint" />
          </View>
        </Card>
        <Card>
          <P>Phone alerts for quotes, jobs and payouts</P>
          <Button title="Turn alerts on" onPress={async () => { const r = await turnOnAlerts(); setMsg(r.message); }} />
          <Button kind="quiet" title="Stop alerts on this phone" onPress={async () => { await turnOffAlerts(); setMsg('Alerts are off for this phone.'); }} />
        </Card>
        <Card>
          <P>{role === 'client' ? 'Your account' : 'Your company account'}</P>
          <Button kind="quiet" title={role === 'client' ? 'Notification choices and account on the site' : 'Company details and payouts on the site'} onPress={() => WebBrowser.openBrowserAsync(`${site}${role === 'client' ? '/account/settings' : '/subcontractor'}`)} />
          <Button kind="quiet" title="Help" onPress={() => Linking.openURL(meta?.help ?? `${site}/contact`)} />
          <Button kind="quiet" title="Privacy" onPress={() => Linking.openURL(meta?.privacy ?? `${site}/privacy`)} />
          <Button kind="quiet" title="Terms" onPress={() => Linking.openURL(meta?.terms ?? `${site}/terms`)} />
          {role === 'client' ? <Button kind="quiet" title="Delete my account" onPress={() => Linking.openURL(`${site}/account/settings`)} /> : null}
        </Card>
        {msg ? <Note kind="warn">{msg}</Note> : null}
        <Button title="Sign out" busy={busy} onPress={async () => { setBusy(true); await signOut(); }} />
      </Screen>
    </ScrollView>
  );
}
