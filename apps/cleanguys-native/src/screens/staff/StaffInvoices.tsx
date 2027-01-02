import { useRef, useState } from 'react';
import { View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { isoDay } from '@almash/kit/time';
import { Button, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { dollars, longDay, shift } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { ANYWAY, FixPayment, METHODS, type FixPay } from './PayFix';
import { ActForm, Chips, FormFields, Go, ListPage, Pill, Section, useRead, when, type F } from './parts';

// The site's /staff/invoices: an invoice to any person or company, and the billing of repeat visits beside it. The
// invoice of a single job is made on the job.
interface Inv { id: string; number: string; kind: string; status: string; title: string | null; name: string | null; company: string | null; email: string; note: string | null; net_cents: number | null; tax_cents: number | null; amount_cents: number; left_cents: number;
  due_date: string | null; paid_at: string | null; token: string; void_reason: string | null; reminded_at: string | null; can_void: boolean; lines: Array<{ label: string; quantity: number; unit_cents: number; total_cents: number; taxed: boolean }>;
  payments: Array<FixPay & { method: string; kind: string; status: string; refunded_cents: number; card: string | null; error: string | null; refund_left_cents: number }> }
interface Data { due_days: number; reminders_on: boolean; invoices: Inv[] }
interface Plan { id: string; bill: 'visit' | 'month'; month_day: number | null; due_days: number | null; auto_charge: boolean; status: string; next_on: string | null; waiting: { n: number; cents: number }; held: number;
  card: { id: string; brand: string | null; last4: string | null; given_at: string } | null;
  invoices: Array<{ id: string; number: string; job_id: string | null; status: string; amount_cents: number; due_date: string | null; card: { status: string; next_try_at: string | null; error: string | null } | null }> }
interface Series { id: string; number: string; job_id: string; client: string | null; email: string; service: string; every_weeks: number; status: string; next_visit: string; total_cents: number; billing: Plan | null }
interface BillingData { on: boolean; card_on: boolean; due_days: number; series: Series[] }
const VIEWS = [['one', 'Invoices'], ['repeat', 'Repeat billing']] as const;
const word = (s: string) => (s === 'void' ? 'cancelled' : s === 'overdue' ? 'past due' : s);

export function StaffInvoices({ params }: Partial<ScreenProps>) {
  const [view, setView] = useState(params?.view === 'repeat' ? 'repeat' : 'one');
  const tabs = <Chips label="Invoices" options={VIEWS} value={view} onChange={setView} />;
  return view === 'repeat' ? <Repeat tabs={tabs} on={params?.on ?? ''} /> : <One tabs={tabs} on={params?.on ?? ''} />;
}

type Line = Record<'label' | 'quantity' | 'unit' | 'taxed', string>;
const LINE: F[] = [{ k: 'label', label: 'What', max: 200 }, { k: 'quantity', label: 'How many', type: 'money' }, { k: 'unit', label: 'Price each ($)', max: 14 }, { k: 'taxed', label: 'HST', type: 'select', options: [['yes', 'With HST'], ['no', 'No HST']] }];
const empty = (): Line => ({ label: '', quantity: '1', unit: '', taxed: 'yes' });
/** The total is worked out on the server and shown before anything is sent. The same press twice is one invoice. */
function Write({ due, onDone }: { due: string; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [lines, setLines] = useState<Line[]>([empty()]); const key = useRef(randomUUID());
  if (!open) return <Button title="Write an invoice" onPress={() => setOpen(true)} />;
  return (
    <Section title="Write an invoice">
      {lines.map((l, i) => <View key={i} style={{ gap: space.s }}><P>{`Line ${i + 1}`}</P>
        <FormFields fields={LINE} values={l} set={(k, v) => setLines((x) => x.map((y, n) => (n === i ? { ...y, [k]: String(v) } : y)))} />
        {lines.length > 1 ? <Button kind="quiet" title={`Take line ${i + 1} away`} onPress={() => setLines((x) => x.filter((_, n) => n !== i))} /> : null}</View>)}
      {lines.length < 30 ? <Button kind="quiet" title="Add a line" onPress={() => setLines((x) => [...x, empty()])} /> : <P quiet>An invoice has up to 30 lines.</P>}
      <P quiet>A discount is a line with a minus in front of its price.</P>
      <ActForm name="writeInvoice" label="Check the total and send" extra={() => ({ request_key: key.current, lines })} onDone={() => { key.current = randomUUID(); setLines([empty()]); onDone(); }} fields={[
        { k: 'name', label: 'Person', max: 120 }, { k: 'company', label: 'Company (optional)', max: 120 }, { k: 'email', label: 'Email the invoice to', type: 'email', max: 200, need: 'the email' }, { k: 'address', label: 'Address (optional)', max: 300 },
        { k: 'title', label: 'What it is for', max: 160, need: 'what it is for' }, { k: 'due_date', label: 'Due', type: 'date', init: due, need: 'the due day' }, { k: 'note', label: 'Note for the client (optional)', type: 'area', max: 1000 }]} />
      <Button kind="quiet" title="Close" onPress={() => setOpen(false)} />
    </Section>
  );
}

function One({ tabs, on }: { tabs: React.ReactNode; on: string }) {
  const go = useGo(); const r = useRead<Data>('invoices_any'); const d = r.data; const [open, setOpen] = useState(on);
  const rows = [...(d?.invoices ?? [])].sort((a, b) => Number(b.id === on) - Number(a.id === on));
  return (
    <ListPage<Inv> title="Invoices" sub="Write one to any person or company, and bill repeat visits. The invoice of a single job is made on the job." read={r} rows={rows} empty="No invoice yet. Write the first one above." keyOf={(i) => i.id}
      top={<View style={{ gap: space.m }}>{tabs}{d ? <Write due={shift(isoDay(new Date()), d.due_days)} onDone={r.reload} /> : null}
        {d ? <P quiet>{d.reminders_on ? 'A past due invoice gets a reminder by email by itself.' : 'Reminders by themselves are off. Send one with the button, or ask an Admin to turn them on in Settings.'}</P> : null}</View>}
      render={(i) => {
        const owed = !['paid', 'void'].includes(i.status); const back = i.payments.filter((p) => p.refund_left_cents > 0);
        return (
          <View style={{ gap: space.s }}>
            <Go title={`${i.number} · ${dollars(i.amount_cents)}`} status={word(i.status)} onPress={() => setOpen(open === i.id ? '' : i.id)}
              detail={`${[i.name, i.company, i.email].filter(Boolean).join(', ')}. ${i.title ?? ''}. ${i.paid_at ? `Paid ${when(i.paid_at)}` : i.status === 'void' ? `Cancelled: ${i.void_reason ?? 'no reason'}` : `Due ${longDay(i.due_date)}${i.left_cents < i.amount_cents ? `, ${dollars(i.left_cents)} left` : ''}`}${i.reminded_at ? `. Reminded ${when(i.reminded_at)}` : ''}`} />
            {open === i.id ? <>
              {i.lines.map((l, n) => <P key={n} quiet>{`${l.label}${l.quantity === 1 ? '' : `, ${l.quantity} x ${dollars(l.unit_cents)}`}${l.taxed ? '' : ' (no HST)'}: ${dollars(l.total_cents)}`}</P>)}
              {i.net_cents === null ? null : <P>{`Before tax ${dollars(i.net_cents)}, HST ${dollars(i.tax_cents)}, total ${dollars(i.amount_cents)}`}</P>}
              {i.note ? <P>{`Note: ${i.note}`}</P> : null}
              <Button kind="quiet" title="Client page, pay link and PDF" onPress={() => go('ClientInvoice', { token: i.token })} />
              {i.payments.map((p) => <P key={p.id} quiet>{[when(p.created_at), dollars(p.amount_cents), p.kind === 'manual' ? p.method.replace(/_/g, ' ') : p.card ?? 'card', p.status === 'succeeded' ? 'paid' : p.status.replace(/_/g, ' '), p.refunded_cents ? `refunded ${dollars(p.refunded_cents)}` : null, p.error].filter(Boolean).join(' · ')}</P>)}
              <FixPayment invoice={i.id} payments={i.payments.filter((p) => p.can_fix)} onDone={r.reload} />
              {owed ? <ActForm name="recordPayment" label="Record the payment" kind="quiet" hidden={{ invoice_id: i.id }} onDone={r.reload} fields={[{ k: 'amount', label: 'Received ($)', type: 'money', init: (i.left_cents / 100).toFixed(2), need: 'the amount' }, { k: 'method', label: 'How', type: 'select', options: METHODS }, { k: 'note', label: 'Note', max: 200 }, ANYWAY]} /> : null}
              {back.length ? <ActForm name="refundInvoice" label="Refund" kind="quiet" hidden={{ invoice_id: i.id }} onDone={r.reload} fields={[{ k: 'payment_id', label: 'Payment', type: 'select', options: back.map((p) => [p.id, `${p.card ?? 'Gift card'}, ${dollars(p.refund_left_cents)} left`] as const) }, { k: 'amount', label: 'Amount ($)', type: 'money', need: 'the amount' }, { k: 'reason', label: 'Why', max: 300, need: 'why' }]} /> : null}
              {owed ? <ActForm name="remindInvoice" label="Send a reminder" kind="quiet" hidden={{ id: i.id }} onDone={r.reload} /> : null}
              {i.can_void ? <ActForm name="voidInvoice" label="Cancel the invoice" kind="quiet" hidden={{ id: i.id }} onDone={r.reload} fields={[{ k: 'reason', label: 'Why (the client reads it)', max: 300, need: 'why' }]} /> : null}
            </> : null}
          </View>
        );
      }} />
  );
}

function Repeat({ tabs, on }: { tabs: React.ReactNode; on: string }) {
  const go = useGo(); const r = useRead<BillingData>('billing'); const d = r.data;
  const rows = [...(d?.series ?? [])].sort((a, b) => Number(b.id === on) - Number(a.id === on));
  const form = (s: Series) => <ActForm name="saveBilling" label={s.billing && s.billing.status !== 'ended' ? 'Change the billing' : 'Start the billing'} kind="quiet" hidden={{ series_id: s.id }} onDone={r.reload} fields={[
    { k: 'bill', label: 'Invoice', type: 'select', init: s.billing?.bill ?? 'visit', options: [['visit', 'After each visit'], ['month', 'Once a month, all visits together']] }, { k: 'month_day', label: 'Day of the month (1 to 28)', type: 'int', init: String(s.billing?.month_day ?? 1) },
    { k: 'due_days', label: 'Days to pay', type: 'int', init: String(s.billing?.due_days ?? d?.due_days ?? '') }, { k: 'auto_charge', label: 'Saved card', type: 'select', init: s.billing?.auto_charge ? 'yes' : 'no', options: [['no', 'The client pays each invoice'], ['yes', 'Offer to save a card']] }]} />;
  return (
    <ListPage<Series> title="Invoices" sub="Repeat visits and how they are billed." read={r} rows={rows} empty="No client has repeat visits yet. Dispatch starts them on a job with Repeat this job." keyOf={(s) => s.id}
      top={<View style={{ gap: space.m }}>{tabs}{d ? <P quiet>{`${d.on ? 'Invoices of these schedules are made on their day by themselves.' : 'Billing by itself is off: no invoice is made from a schedule yet.'} ${d.card_on ? 'A saved card is charged on the due day, only with the client\'s own yes.' : 'Charging a saved card is off.'}`}</P> : null}</View>}
      render={(s) => { const b = s.billing; return (
        <View style={{ gap: space.s }}>
          <Go title={`${s.client ?? s.email}: ${s.service}`} detail={`${s.number} · every ${s.every_weeks === 1 ? 'week' : `${s.every_weeks} weeks`} · ${dollars(s.total_cents)} a visit with HST · ${s.status === 'active' ? `next visit ${longDay(s.next_visit)}` : `visits ${s.status}`}`} onPress={() => go('StaffJob', { id: s.job_id })} />
          <Pill value={b ? b.status : 'no billing'} />
          {b ? <>
            <P>{`${b.bill === 'month' ? `One invoice a month on day ${b.month_day}${b.status === 'active' && b.next_on ? `, next ${longDay(b.next_on)}` : ''}.` : 'An invoice after each visit is done.'}${b.waiting.n ? ` ${b.waiting.n} done ${b.waiting.n === 1 ? 'visit waits' : 'visits wait'} for the next invoice: ${dollars(b.waiting.cents)}.` : ''}${b.held ? ` ${b.held} held back while a problem is open.` : ''}`}</P>
            <P quiet>{b.card ? `Saved card: ${b.card.brand ?? 'card'} ending ${b.card.last4 ?? ''}, agreed ${when(b.card.given_at)}.` : b.auto_charge ? 'No saved card. The client can save one when they pay an invoice.' : 'The client pays each invoice.'}</P>
            {b.invoices.map((i) => <Go key={i.id} title={`${i.number} · ${dollars(i.amount_cents)}`} status={word(i.status)} detail={[i.due_date && !['paid', 'void'].includes(i.status) ? `due ${longDay(i.due_date)}` : null, i.card?.error ? `card: ${i.card.error}` : null].filter(Boolean).join(' · ') || undefined} onPress={() => (i.job_id ? go('StaffJob', { id: i.job_id }) : go('StaffInvoices', { on: i.id }))} />)}
            {s.status === 'ended' && b.status === 'ended' ? null : form(s)}
            {b.status === 'active' ? <ActForm name="setBilling" label="Pause the billing" kind="quiet" hidden={{ id: b.id, status: 'paused' }} onDone={r.reload} /> : b.status === 'paused' ? <ActForm name="setBilling" label="Start the billing again" kind="quiet" hidden={{ id: b.id, status: 'active' }} onDone={r.reload} /> : null}
            {b.status === 'ended' ? null : <ActForm name="setBilling" label="End the billing" kind="quiet" hidden={{ id: b.id, status: 'ended' }} onDone={r.reload} />}
            {b.card ? <ActForm name="cardOff" label="Take the card off" kind="quiet" hidden={{ id: b.card.id }} onDone={r.reload} /> : null}
          </> : form(s)}
        </View>); }} />
  );
}
