import { useState } from 'react';
import { Button, Card, Note, P, Skeleton } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { clearRole, saveFunctions } from '../../session';
import { useGo } from '../../nav';
import { forgetMe, staff, useMe } from './parts';
import { Title } from '../../ui/title';

// The staff sign-in on this phone (Settings links here): who is signed in, the role, and signing out, which ends this
// phone's token and its hub session on the server too (as the website's sign-out does).
export function StaffSettings() {
  const me = useMe(); const go = useGo();
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  async function out() {
    setBusy(true);
    const r = await staff.signOut();
    if (!r.ok && r.code !== 'auth') { setBusy(false); setMsg(r.error); return; }
    await clearRole('staff'); await saveFunctions([]); forgetMe(); setBusy(false);
    setMsg('Signed out of the staff portal on this phone. Close and reopen the app to refresh the portals.');
  }
  if (!me) return <Screen><Skeleton lines={3} /></Screen>;
  return (
    <Screen>
      <Title>Your sign-in</Title>
      <Card>
        <P>{me.name}</P>
        <P quiet>Role: {me.role === 'admin' ? 'Admin' : me.role.charAt(0).toUpperCase() + me.role.slice(1)}</P>
        <P quiet>Signed in with Almash and a second step. The sign-in ends by itself after the hours an Admin set, then you sign in again.</P>
        {me.grace ? <Note kind="warn">The sign-in service is not answering. Money actions wait until it answers again.</Note> : null}
      </Card>
      {me.suspended ? <Button title="Ask for my access back" onPress={() => go('StaffRestore')} /> : null}
      <Button kind="quiet" title="Sign out of the staff portal" busy={busy} onPress={out} />
      {msg ? <Note kind="ok">{msg}</Note> : null}
    </Screen>
  );
}
