import { P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { dollars } from '../../api/staff';
import { useGo } from '../../nav';
import { Go, Page, Section, useRead, when } from './parts';
import { shortDay } from '../../ui/month';

// The site's /staff/payments: every deposit, invoice payment and payment by hand, newest first.
interface Data {
  payments: Array<{ id: string; reference: string; kind: string; method: string; status: string; amount_cents: number; refunded_cents: number; card: string | null; error: string | null; created_at: string; job_id: string | null }>;
  unlinked: Array<{ intent_id: string; amount_cents: number; status: string; description: string | null; seen_at: string }>;
  overdue: Array<{ number: string; job_id: string; amount_cents: number; due_date: string; reminders: number }>;
}

const HAND: Record<string, string> = { etransfer: 'e-Transfer', gift_card: 'gift card' };
export function StaffPayments() {
  const go = useGo();
  const r = useRead<Data>('payments'); const d = r.data;
  return (
    <Page title="Payments" sub="Every deposit, invoice payment and payment by hand, newest first. Past-due invoices are chased by email, then text, then a To-do." {...r}>
      {d ? <>
        <Section title="Invoices past due" i={0}>{d.overdue.length ? d.overdue.map((i) => <Go key={i.number} title={i.number} detail={`${dollars(i.amount_cents)} · due ${shortDay(i.due_date)} · ${i.reminders} reminder${i.reminders === 1 ? '' : 's'}`} onPress={() => go('StaffJob', { id: i.job_id })} />) : <Empty title="No invoice is past due." />}</Section>
        <Section title="Payments" i={1}>{d.payments.length ? d.payments.map((p) => {
          const detail = [when(p.created_at), dollars(p.amount_cents), p.kind === 'manual' ? HAND[p.method] ?? p.method.replace(/_/g, ' ') : p.card ?? 'card', p.status === 'succeeded' ? 'paid' : p.status.replace(/_/g, ' '), p.refunded_cents ? `refunded ${dollars(p.refunded_cents)}` : null, p.error].filter(Boolean).join(' · ');
          return p.job_id ? <Go key={p.id} title={p.reference} detail={detail} onPress={() => go('StaffJob', { id: p.job_id! })} /> : <Go key={p.id} title={p.reference} detail={detail} onPress={r.reload} />;
        }) : <Empty title="No payment yet." />}</Section>
        <Section title="At the processor, not on a job" i={2}>{d.unlinked.length ? d.unlinked.map((u) => <P key={u.intent_id}>{[when(u.seen_at), dollars(u.amount_cents), u.status, u.description ?? 'No description'].join(' · ')}</P>) : <Empty title="Every processor payment is on a job." />}</Section>
      </> : null}
    </Page>
  );
}
