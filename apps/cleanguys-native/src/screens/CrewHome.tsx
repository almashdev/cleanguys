import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text } from 'react-native';
import { money, words, type CrewHome as Home, type CrewJobRow } from '../api';
import { api } from '../session';
import { Button, Card, Empty, Reveal, H1, Note, P, Screen, Skeleton, success } from '@almash/kit/native-app/ui';
import { useTheme } from '@almash/kit/native-app/theme';
import { HIT } from '@almash/kit/native-app/theme';

const when = (j: CrewJobRow) => [j.date, j.start ? j.start.slice(0, 5) : ''].filter(Boolean).join(' ');
/** Today and what is next for a crew company, with job offers to accept or decline. */
export function CrewHomeScreen({ openJob }: { openJob: (id: string) => void }) {
  const { c } = useTheme();
  const [h, setH] = useState<Home | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.crewHome(); if (r.ok) { setH(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  async function answer(id: string, a: 'accept' | 'decline') {
    setBusy(id); const r = await api.crewOffer(id, a); setBusy(null);
    if (r.ok) { success(); load(); } else setErr(r.error);
  }
  const row = (j: CrewJobRow, i: number) => (
    <Reveal key={j.id} i={i}>
      <Pressable accessibilityRole="link" style={{ minHeight: HIT }} onPress={() => openJob(j.id)}>
        <Card><Text numberOfLines={2} style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{j.service}{j.city ? `, ${j.city}` : ''}</Text><P quiet>{words(j.status)}{when(j) ? `, ${when(j)}` : ''}{j.payout_cents ? `, ${money(j.payout_cents)}` : ''}</P></Card>
      </Pressable>
    </Reveal>
  );
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Screen>
        <H1>{h ? h.company.name : 'Today'}</H1>
        {err ? <Note kind="bad">{err}</Note> : null}
        {h === null && !err ? <Skeleton lines={3} /> : null}
        {h?.offers.map((o) => (
          <Card key={o.offer_id}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>New job: {o.service}{o.city ? `, ${o.city}` : ''}</Text>
            <P quiet>{when(o)}. Pays {money(o.offer_payout_cents)}.</P>
            <Button title="Take the job" busy={busy === o.offer_id} onPress={() => answer(o.offer_id, 'accept')} />
            <Button kind="quiet" title="Not this one" disabled={busy === o.offer_id} onPress={() => answer(o.offer_id, 'decline')} />
          </Card>
        ))}
        {h ? <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '600', color: c.text }}>Today</Text> : null}
        {h && h.today.length === 0 ? <Empty title="Nothing today" body="Jobs for today show here." /> : h?.today.map(row)}
        {h && h.upcoming.length ? <><Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '600', color: c.text }}>Coming up</Text>{h.upcoming.map(row)}</> : null}
      </Screen>
    </ScrollView>
  );
}
