import { useState } from 'react';
import { Button, Card, H2, Note, P, Skeleton } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { clearRole } from '../../session';
import { Problem, useLoad } from '../partners/hooks';
import { investor } from './data';
import { Title } from '../../ui/title';

/** The investor's sign-in on this phone: who it is, how alerts work, and sign out. */
export function InvestorSettings() {
  const { data: me, err, code, loading, reload } = useLoad(() => investor.me());
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  async function out() { setBusy(true); await investor.signOut(); await clearRole('investor'); setBusy(false); setDone(true); }
  return (
    <Screen>
      <Title>Investor portal</Title>
      <Problem err={err} code={code} retry={reload} />
      {me === null && loading ? <Skeleton lines={3} /> : null}
      {me ? (
        <>
          <Card><H2>Your details</H2><P>{me.name}</P><P quiet>{me.email}</P><P quiet>To change them, write to investors@cleanguys.ca.</P></Card>
          <Card>
            <H2>Alerts</H2>
            <P>Each new document or new version is emailed to you as it is added, and shows under Updates with a New mark.</P>
            <P quiet>{me.unread > 0 ? `${me.unread} new notice${me.unread === 1 ? '' : 's'} waiting.` : 'No new notices.'}</P>
          </Card>
        </>
      ) : null}
      {done ? <Note kind="ok">You are signed out of the investor portal on this phone.</Note> : null}
      <Button title="Sign out" onPress={out} busy={busy} />
    </Screen>
  );
}
