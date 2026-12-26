import { useState } from 'react';
import { Button, Note, P, Skeleton, success } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { forgetMe, staff, useMe } from './parts';
import { Title } from '../../ui/title';

// The site's /staff-restore: the only page a suspended staff member can open. Why the access stopped and one button to
// ask for it back.
export function StaffRestore() {
  const me = useMe();
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!me) return <Screen><Skeleton lines={3} /></Screen>;
  if (!me.suspended) return <Screen><Title>Your access is on</Title><P quiet>Open the Staff portal to carry on.</P></Screen>;
  const asked = Boolean(me.restore?.requested_at) || msg?.ok;
  async function ask() {
    setBusy(true); const r = await staff.restore(); setBusy(false);
    if (r.ok) { success(); forgetMe(); setMsg({ ok: true, text: r.data.message }); } else setMsg({ ok: false, text: r.error });
  }
  return (
    <Screen>
      <Title>You no longer have access</Title>
      <P quiet>{me.restore?.reason ?? 'Your access to the staff portal is suspended'}. Nothing of your work is lost.</P>
      <P quiet>{asked ? 'You asked for your access back. An Admin was told and restores it.' : 'Ask for it back and an Admin restores it.'}</P>
      <Button title={asked ? 'Ask again' : 'Ask for my access back'} busy={busy} onPress={ask} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
    </Screen>
  );
}
