import { useState } from 'react';
import { P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import type { ScreenProps } from '../../slice';
import { Chips, Page, Section, Tiles, useRead } from './parts';

// The site's /staff/kpis: the business in numbers for the last 7, 30 or 90 days.
interface K { days: number; leads: number; leads_won: number; quotes_sent: number; quotes_accepted: number; accept_rate: number | null; jobs_done: number; jobs_cancelled: number; revenue_cents: number; paid_cents: number; tips_cents: number; problems_opened: number; top_services: Array<{ service: string; jobs: number }> }
const usd = (c: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(c / 100);
const DAYS = [['7', '7 days'], ['30', '30 days'], ['90', '90 days']] as const;

export function StaffKpis({ params }: Partial<ScreenProps>) {
  const [days, setDays] = useState(DAYS.some(([k]) => k === params?.days) ? params!.days! : '30');
  const r = useRead<K>('kpis', { days }); const k = r.data;
  return (
    <Page title="Numbers" sub={k ? `The last ${k.days} days.` : undefined} {...r}>
      <Chips label="Period" options={DAYS} value={days} onChange={setDays} />
      {k ? <>
        <Section title="Sales" i={0}><Tiles items={[{ label: 'Leads', value: k.leads }, { label: 'Leads won', value: k.leads_won }, { label: 'Quotes sent', value: k.quotes_sent }, { label: 'Quotes accepted', value: k.accept_rate === null ? `${k.quotes_accepted}` : `${k.quotes_accepted} (${k.accept_rate}%)` }]} /></Section>
        <Section title="Jobs and money" i={1}><Tiles items={[{ label: 'Jobs done', value: k.jobs_done }, { label: 'Jobs cancelled', value: k.jobs_cancelled }, { label: 'Work done (value)', value: usd(k.revenue_cents) }, { label: 'Paid by clients', value: usd(k.paid_cents) }, { label: 'Tips', value: usd(k.tips_cents) }, { label: 'Problems reported', value: k.problems_opened }]} /></Section>
        <Section title="Top services" i={2}>{k.top_services.length === 0 ? <Empty title="No jobs in this period." /> : k.top_services.map((s, i) => <P key={s.service}>{i + 1}. {s.service}: {s.jobs} jobs</P>)}</Section>
      </> : null}
    </Page>
  );
}
