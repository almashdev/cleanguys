import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { money, words } from '../api';
import { api } from '../session';
import { Card, H1, Note, P, Screen, Skeleton } from '@almash/kit/native-app/ui';
import { useTheme } from '@almash/kit/native-app/theme';

type Money = { total_cents: number; paid_cents: number; balance_cents: number };
type J = { job_number: string; status: string; service: string; date: string | null; start: string | null; crew: string | null; address: { line1?: string; city?: string } | null; money?: Money; updates?: Array<{ label: string; at: string }> };
/** One of my jobs: where it stands, when, who is coming and what is owed. Changes and tips stay on the site. */
export function Job({ id }: { id: string }) {
  const { c } = useTheme();
  const [j, setJ] = useState<J | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.job(id).then((r) => (r.ok ? setJ(r.data as unknown as J) : setErr(r.error))); }, [id]);
  return (
    <ScrollView>
      <Screen>
        {err ? <Note kind="bad">{err}</Note> : j === null ? <Skeleton lines={3} /> : (
          <>
            <H1>{j.service}</H1>
            <Card><Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{words(j.status)}</Text>
              <P quiet>Job {j.job_number}{j.date ? `, ${j.date}` : ''}</P>
              {j.address?.line1 ? <P quiet>{j.address.line1}{j.address.city ? `, ${j.address.city}` : ''}</P> : null}
              {j.crew ? <P quiet>Crew: {j.crew}</P> : null}</Card>
            {j.money ? <Card><P>Total {money(j.money.total_cents)}</P><P quiet>Paid {money(j.money.paid_cents)}. Balance {money(j.money.balance_cents)}.</P></Card> : null}
            {j.updates?.map((u, i) => <P key={i} quiet>{u.label}</P>)}
          </>
        )}
      </Screen>
    </ScrollView>
  );
}
