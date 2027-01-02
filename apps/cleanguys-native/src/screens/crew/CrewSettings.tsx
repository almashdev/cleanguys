import { useState } from 'react';
import { Button, Card, H2, Note, P } from '@almash/kit/native-app/ui';
import { turnOffAlerts, turnOnAlerts } from '../../push';
import { clearRole } from '../../session';
import { Bank, Details } from './CrewOnboarding';
import { DeleteCompany } from './DeleteCompany';
import { PageList, crewApi, useLoad, Waiting } from './parts';
import { NoticeCard } from '../../ui/notices';
import { Title } from '../../ui/title';

/** Settings for a crew sign-in (Settings.tsx opens this): company details, phone alerts and payout details, as the site's Account page offers them. */
export function CrewSettings() {
  const { data: d, err, offline, reload } = useLoad(() => crewApi.account());
  const [msg, setMsg] = useState<string | null>(null);
  if (!d) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  return <PageList onRefresh={reload} items={[
    <Title key="t">Your company account</Title>,
    <Details key="d" d={d} done={reload} />,
    <Card key="a"><H2>Phone alerts</H2><P quiet>Offers, jobs and payouts reach this phone.</P>
      <Button title="Turn alerts on" onPress={async () => setMsg((await turnOnAlerts()).message)} />
      <Button kind="quiet" title="Stop alerts on this phone" onPress={async () => { await turnOffAlerts(); setMsg('Alerts are off for this phone.'); }} />
      {msg ? <Note kind="warn">{msg}</Note> : null}</Card>,
    <NoticeCard key="n" load={crewApi.notices} save={crewApi.saveNotices} />,
    <Bank key="b" d={d} done={reload} />,
    <DeleteCompany key="x" remove={async (confirm) => { const r = await crewApi.deleteAccount(confirm); if (r.ok) await clearRole('crew'); return r; }} />
  ]} />;
}
