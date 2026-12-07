import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text } from 'react-native';
import { money, words, type CrewJobRow } from '../api';
import { api } from '../session';
import { Card, Empty, Reveal, H1, Note, P, Screen, Skeleton } from '@almash/kit/native-app/ui';
import { useTheme } from '@almash/kit/native-app/theme';
import { HIT } from '@almash/kit/native-app/theme';

/** Every job of the company: open first, then done. */
export function CrewJobs({ openJob }: { openJob: (id: string) => void }) {
  const { c } = useTheme();
  const [d, setD] = useState<{ open: CrewJobRow[]; done: CrewJobRow[] } | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.crewJobs(); if (r.ok) { setD(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const list = (title: string, rows: CrewJobRow[]) => rows.length === 0 ? null : (
    <>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '600', color: c.text }}>{title}</Text>
      {rows.map((j, i) => (
        <Reveal key={j.id} i={i}>
          <Pressable accessibilityRole="link" style={{ minHeight: HIT }} onPress={() => openJob(j.id)}>
            <Card><Text numberOfLines={2} style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{j.service}{j.city ? `, ${j.city}` : ''}</Text><P quiet>{j.job_number}, {words(j.status)}{j.date ? `, ${j.date}` : ''}{j.payout_cents ? `, ${money(j.payout_cents)}` : ''}</P></Card>
          </Pressable>
        </Reveal>))}
    </>
  );
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Screen>
        <H1>Jobs</H1>
        {err ? <Note kind="bad">{err}</Note> : null}
        {d === null && !err ? <Skeleton lines={4} /> : d && d.open.length + d.done.length === 0 ? <Empty title="No jobs yet" body="Jobs you take show here." /> : <>{list('Open', d?.open ?? [])}{list('Done', d?.done ?? [])}</>}
      </Screen>
    </ScrollView>
  );
}
