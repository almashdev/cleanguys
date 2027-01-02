import { View } from 'react-native';
import { space } from '@almash/kit/native-app/theme';
import { P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { dollars } from '../../api/staff';
import { useGo } from '../../nav';
import { ANYWAY, FixPayment, METHODS, NoTransfer, type FixPay } from './PayFix';
import { ActForm, Go, Page, Section, useRead, when } from './parts';
import { shortDay } from '../../ui/month';

// The site's /staff/payments: every deposit, invoice payment and payment by hand, newest first.
interface Data {
  payments: Array<{ id: string; reference: string; kind: string; method: string; status: string; amount_cents: number; refunded_cents: number; card: string | null; error: string | null; created_at: string; job_id: string | null; invoice_id?: string | null }>;
  unlinked: Array<{ intent_id: string; amount_cents: number; status: string; description: string | null; seen_at: string }>;
  overdue: Array<{ id?: string; number: string; job_id: string | null; amount_cents: number; due_date: string; reminders: number }>;
}

interface Bank {
  by_itself: boolean; owner: boolean;
  waiting: Array<{ id: string; amount_cents: number; sender: string | null; memo: string | null; bank_reference: string | null; at: string; verified: boolean; why: string | null; item: string | null }>;
  open: Array<{ item: string; number: string; name: string | null; owed_cents: number }>;
  said: Array<{ ref: string; number: string; name: string | null; cents: number; what: string; said_at: string | null; quote_id: string | null; job_id: string | null; invoice_id: string | null }>;
  loose: Array<FixPay & { name: string | null; status: string }>;
}
const HAND: Record<string, string> = { etransfer: 'e-Transfer', gift_card: 'gift card' };
export function StaffPayments() {
  const go = useGo();
  const r = useRead<Data>('payments'); const d = r.data; const b = useRead<Bank>('bank_receipts'); const k = b.data;
  const done = () => { b.reload(); r.reload(); };
  return (
    <Page title="Payments" sub="Every deposit, invoice payment and payment by hand, newest first. Past-due invoices are chased by email, then text, then a To-do." {...r}>
      {k ? <>
        <Section title="e-Transfers from the bank">
          <P quiet>{k.by_itself ? 'Proven e-Transfers are recorded by themselves. You get a To do only when the site and its AI cannot place one.' : 'Every e-Transfer waits for a person.'}</P>
          {k.owner ? <ActForm key={String(k.by_itself)} name="switchETransfer" label={k.by_itself ? 'Stop recording by itself' : 'Record proven ones by itself'} kind="quiet" hidden={{ on: k.by_itself ? '' : 'on' }} onDone={done} /> : null}
          {k.waiting.length ? k.waiting.map((x) => <View key={x.id} style={{ gap: space.s, paddingVertical: space.s }}>
            <P>{`${dollars(x.amount_cents)}${x.sender ? ` from ${x.sender}` : ''}`}</P>
            <P quiet>{[when(x.at), x.memo ? `Message: ${x.memo}` : 'No message', x.bank_reference].filter(Boolean).join(' · ')}</P>
            {x.why ? <P quiet>{`${x.why}${x.verified ? '' : ' Check the bank account first.'}`}</P> : null}
            <ActForm name="settleETransfer" label={`Record ${dollars(x.amount_cents)}`} hidden={{ id: x.id, do: 'record' }} onDone={done} fields={[{ k: 'item', label: 'For', type: 'select', init: x.item ?? '', need: 'what it pays', options: k.open.map((o) => [o.item, [o.number, o.name, `${dollars(o.owed_cents)} owed`].filter(Boolean).join(', ')] as const) }]} />
            <ActForm name="settleETransfer" label="Close it without recording" kind="quiet" hidden={{ id: x.id, do: 'ignore' }} onDone={done} fields={[{ k: 'note', label: 'Why', max: 500, need: 'why' }]} />
          </View>) : <Empty title="No e-Transfer waits." />}
        </Section>
        {k.said.length ? <Section title="e-Transfers and deposits to come">{k.said.map((x) => <View key={x.ref} style={{ gap: space.s, paddingVertical: space.s }}>
          <P>{[x.number, x.name, `${x.what} ${dollars(x.cents)}`].filter(Boolean).join(' · ')}</P>
          <P quiet>{x.said_at ? `The client said it is sent, ${when(x.said_at)}` : 'Not paid yet'}</P>
          <ActForm name="recordPayment" label="Record the payment" kind="quiet" hidden={x.quote_id ? { quote_id: x.quote_id } : { job_id: x.job_id ?? '', invoice_id: x.invoice_id ?? '' }} onDone={done} fields={[
            { k: 'amount', label: 'Received ($)', type: 'money', init: (x.cents / 100).toFixed(2), need: 'the amount' }, { k: 'method', label: 'How', type: 'select', options: METHODS }, { k: 'note', label: 'Note', max: 200 }, ANYWAY]} />
          <NoTransfer hidden={{ ref: x.ref }} onDone={done} />
        </View>)}</Section> : null}
        {k.loose.length ? <Section title="Paid on a quote with no job">{k.loose.map((x) => <View key={x.id} style={{ gap: space.s, paddingVertical: space.s }}>
          <P>{[x.reference, x.name, dollars(x.amount_cents), x.status].filter(Boolean).join(' · ')}</P><FixPayment payments={[x]} onDone={done} />
        </View>)}</Section> : null}
      </> : b.error ? <P>{b.error}</P> : null}
      {d ? <>
        <Section title="Invoices past due" i={0}>{d.overdue.length ? d.overdue.map((i) => <Go key={i.number} title={i.number} detail={`${dollars(i.amount_cents)} · due ${shortDay(i.due_date)} · ${i.reminders} reminder${i.reminders === 1 ? '' : 's'}`} onPress={() => (i.job_id ? go('StaffJob', { id: i.job_id }) : go('StaffInvoices', { on: i.id ?? '' }))} />) : <Empty title="No invoice is past due." />}</Section>
        <Section title="Payments" i={1}>{d.payments.length ? d.payments.map((p) => {
          const detail = [when(p.created_at), dollars(p.amount_cents), p.kind === 'manual' ? HAND[p.method] ?? p.method.replace(/_/g, ' ') : p.card ?? 'card', p.status === 'succeeded' ? 'paid' : p.status.replace(/_/g, ' '), p.refunded_cents ? `refunded ${dollars(p.refunded_cents)}` : null, p.error].filter(Boolean).join(' · ');
          return p.job_id ? <Go key={p.id} title={p.reference} detail={detail} onPress={() => go('StaffJob', { id: p.job_id! })} /> : p.invoice_id ? <Go key={p.id} title={p.reference} detail={detail} onPress={() => go('StaffInvoices', { on: p.invoice_id! })} /> : <Go key={p.id} title={p.reference} detail={detail} onPress={r.reload} />;
        }) : <Empty title="No payment yet." />}</Section>
        <Section title="At the processor, not on a job" i={2}>{d.unlinked.length ? d.unlinked.map((u) => <P key={u.intent_id}>{[when(u.seen_at), dollars(u.amount_cents), u.status, u.description ?? 'No description'].join(' · ')}</P>) : <Empty title="Every processor payment is on a job." />}</Section>
      </> : null}
    </Page>
  );
}
