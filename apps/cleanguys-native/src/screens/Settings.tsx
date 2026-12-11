import { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import type { Meta } from '../api';
import { useGo } from '../nav';
import { allScreens } from '../slices';
import { biometricOn, setBiometric } from '../session';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, H1, Note, P } from '@almash/kit/native-app/ui';
import { Screen } from '../guide-scroll';
import { space, useTheme } from '@almash/kit/native-app/theme';
import type { Role } from '../api';

/** This phone's settings for one sign-in: unlock, alerts, the role's own account screen (a slice's screen), help and legal screens, sign out. */
const ACCOUNT: Record<Role, string> = { client: 'AccountSettings', crew: 'CrewSettings', staff: 'StaffSettings', fleet: 'FleetAccount', investor: 'InvestorSettings' };
export function Settings({ meta: _meta, role, signOut }: { meta: Meta | null; role: Role; signOut: () => void | Promise<void> }) {
  const { c } = useTheme();
  const go = useGo();
  const [bio, setBio] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { biometricOn().then(setBio); }, []);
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
          <P>{role === 'client' ? 'Your account' : role === 'crew' ? 'Your company account' : 'Your sign-in'}</P>
          {allScreens[ACCOUNT[role]] ? <Button kind="quiet" title="Account details, alerts and delete account" onPress={() => go(ACCOUNT[role])} /> : null}
          {(['Contact', 'Privacy', 'Terms'] as const).filter((n) => allScreens[n]).map((n) => <Button key={n} kind="quiet" title={n === 'Contact' ? 'Help' : n} onPress={() => go(n)} />)}
        </Card>
        {msg ? <Note kind="warn">{msg}</Note> : null}
        <Button title="Sign out" busy={busy} onPress={async () => { setBusy(true); await signOut(); }} />
      </Screen>
    </ScrollView>
  );
}
