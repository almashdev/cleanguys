import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text } from 'react-native';
import { money, words, type Account } from '../api';
import { api } from '../session';
import { Card, Empty, Reveal, H1, Note, P, Screen, Skeleton } from '@almash/kit/native-app/ui';
import { useTheme } from '@almash/kit/native-app/theme';
import { HIT } from '@almash/kit/native-app/theme';

/** The client's jobs, newest first, with what is open: a quote to review or an invoice to pay opens on the site. */
export function Jobs({ openJob, openSite }: { openJob: (id: string) => void; openSite: (path: string) => void }) {
  const { c } = useTheme();
  const [a, setA] = useState<Account | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.me(); if (r.ok) { setA(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const openQuotes = a?.quotes.filter((q) => q.open) ?? [];
  const unpaid = a?.invoices.filter((i) => i.status !== 'paid' && !i.paid_at) ?? [];
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Screen>
        <H1>{a?.customer?.name ? `Hi, ${a.customer.name.split(' ')[0]}` : 'Your jobs'}</H1>
        {err ? <Note kind="bad">{err}</Note> : null}
        {openQuotes.map((q) => (
          <Pressable key={q.number} accessibilityRole="link" style={{ minHeight: HIT }} onPress={() => openSite(`/q/${q.token}`)}>
            <Card><Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>Quote {q.number} is ready</Text><P quiet>{q.service}, {money(q.total_cents)}. Open it to accept.</P></Card>
          </Pressable>
        ))}
        {unpaid.map((i) => (
          <Pressable key={i.id} accessibilityRole="link" style={{ minHeight: HIT }} onPress={() => openSite(`/invoice/${i.token}`)}>
            <Card><Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>Invoice {i.number}: {money(i.amount_cents)}</Text><P quiet>{i.due_date ? `Due ${i.due_date}.` : 'Open it to pay.'}</P></Card>
          </Pressable>
        ))}
        {a === null && !err ? <Skeleton lines={3} /> : a && a.jobs.length === 0 && a.requests.length === 0
          ? <Empty title="No jobs yet" body="Ask for a quote on the first tab. Your jobs and quotes show here." />
          : a?.jobs.map((j, i) => (
            <Reveal key={j.id} i={i}>
              <Pressable accessibilityRole="link" style={{ minHeight: HIT }} onPress={() => openJob(j.id)}>
                <Card><Text numberOfLines={2} style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{j.service}</Text><P quiet>{words(j.status)}{j.date ? `, ${j.date}` : ''}</P></Card>
              </Pressable>
            </Reveal>))}
        {a?.requests.length ? <><Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '600', color: c.text }}>Waiting for a quote</Text>
          {a.requests.map((r) => <Card key={r.number}><Text style={{ fontSize: 16, color: c.text }}>{r.service}</Text><P quiet>Request {r.number}</P></Card>)}</> : null}
      </Screen>
    </ScrollView>
  );
}
