import { useEffect, useState } from 'react';
import { Button, Card, Field, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { PhoneNumber } from './PhoneNumber';
import { dollars } from '../../api/staff';
import { staffTierLine, type RewardStatus } from '../../api/rewards';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { RequestBits, type RequestInfo } from './RequestBits';
import { ActForm, Choice, Facts, Go, Page, Pill, Section, useRead, when } from './parts';
import { shortDay } from '../../ui/month';

// The site's /staff/quotes/[id]: the quote builder. Lines (services and add-ons), rush, a code, a hand-set price and a
// note for the client. The totals and the deposit are worked out by the database on every save; a sent quote that
// changes goes out again at once.
interface Line { label: string; kind: string; quantity: number; unit_cents: number; total_cents: number; service_slug: string | null }
interface Quote {
  rewards: RewardStatus | null;
  id: string; number: string; status: string; token: string; name: string | null; email: string; phone: string | null; service: string; address: { line1?: string; city?: string; postal?: string } | null;
  preferred_date: string | null; chosen_date: string | null; subtotal_cents: number; rush: boolean; rush_cents: number; discount_code: string | null; discount_cents: number; discount_label: string | null; override_cents: number | null;
  tax_cents: number; total_cents: number; deposit_cents: number; note: string | null; sent_at: string | null; expires_at: string | null; signed_at: string | null; deposit_paid_at: string | null;
  decline_reason: string | null; job_id: string | null; job_number: string | null; booked_by: string | null; book_reason: string | null; lead_id: string | null; sign_status: string | null;
  request: (RequestInfo & { notes: string | null }) | null;
  emailed: boolean;
  lines: Line[]; services: Array<{ slug: string; name: string; from_cents: number | null }>; history: Array<{ summary: string; at: string }>;
}
type Row = { label: string; kind: string; quantity: string; unit: string };
const cents = (c: number) => (c / 100).toFixed(2);
const rowsOf = (q: Quote): Row[] => [...q.lines.map((l) => ({ label: l.label, kind: l.kind, quantity: String(Number(l.quantity)), unit: cents(l.unit_cents) })), ...Array.from({ length: 3 }, () => ({ label: '', kind: 'service', quantity: '', unit: '' }))];

/** The quote lines: work, type, quantity and price each; three empty rows to add more, as on the site. */
function LinesEditor({ q, done }: { q: Quote; done: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => rowsOf(q));
  // a save brings new lines; the 30 second refresh with the same lines keeps what is being typed
  const saved = JSON.stringify(q.lines);
  useEffect(() => { setRows(rowsOf(q)); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (i: number, k: keyof Row, v: string) => setRows((o) => o.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <>
      {rows.map((l, i) => (
        <Card key={i}>
          <Field label={`Line ${i + 1} work`} value={l.label} onChangeText={(t) => set(i, 'label', t)} maxLength={120} />
          {q.services.length ? <Choice f={{ k: 'service', label: 'Or pick a service', options: q.services.map((s) => [s.name, s.name] as const) }} value={l.label} onChange={(v) => set(i, 'label', v)} /> : null}
          <Button kind="quiet" title={l.kind === 'addon' ? 'Type: Add-on' : 'Type: Service'} onPress={() => set(i, 'kind', l.kind === 'addon' ? 'service' : 'addon')} />
          <Field label={`Line ${i + 1} quantity`} value={l.quantity} onChangeText={(t) => set(i, 'quantity', t)} keyboardType="decimal-pad" />
          <Field label={`Line ${i + 1} price each ($)`} value={l.unit} onChangeText={(t) => set(i, 'unit', t)} keyboardType="decimal-pad" />
        </Card>))}
      <ActForm name="saveQuote" guide="quote-save" label={q.status === 'sent' ? 'Save and update the client\'s quote' : 'Save the quote'} hidden={{ id: q.id }} onDone={done} extra={() => ({ lines: rows.map((r) => ({ ...r, service_slug: '' })) })} fields={[
        { k: 'rush', label: 'Rush (surcharge before tax)', type: 'switch', init: q.rush }, { k: 'code', label: 'Promo or prize code', max: 20, init: q.discount_code ?? '' },
        { k: 'total', label: 'Hand-set price before tax ($, optional)', type: 'money', init: q.override_cents ? cents(q.override_cents) : '' },
        { k: 'note', label: 'Note for the client (optional)', type: 'area', max: 1000, init: q.note ?? '' }, ...(q.status === 'sent' ? [{ k: 'tell', label: 'Tell the client by email', type: 'switch' as const, init: true }] : [])]} />
    </>
  );
}

export function StaffQuote({ params }: ScreenProps) {
  const go = useGo();
  const r = useRead<Quote | null>('quote', { id: params.id ?? '' }); const q = r.data;
  if (!q) return <Page title="Quote" loading={r.loading} error={r.error ?? (r.loading ? null : 'That quote was not found.')} reload={r.reload} />;
  const editable = q.status === 'pending' || q.status === 'sent';
  const done = () => r.reload();
  return (
    <Page title={`Quote ${q.number}`} sub={`${q.name ?? 'No name'} · ${q.service} · ${[q.address?.line1, q.address?.city].filter(Boolean).join(', ') || 'No address'}`}>
      {q.lead_id ? <Go title="Lead" onPress={() => go('StaffLead', { id: q.lead_id! })} /> : null}
      {q.request ? <Section title="What the client asked for"><RequestBits r={q.request} />{q.request.notes ? <Card><P>{q.request.notes}</P></Card> : null}</Section> : null}
      <Section title="Lines" right={<Pill value={q.status === 'pending' ? 'draft' : q.status} />} i={0}>
        {editable ? <LinesEditor q={q} done={done} /> : q.lines.map((l, i) => <P key={i}>{`${l.label}${Number(l.quantity) !== 1 ? ` x ${Number(l.quantity)}` : ''} · ${dollars(l.total_cents)}`}</P>)}
      </Section>
      <Section title="Totals" i={1}>
        <Facts rows={[
          ['Lines', dollars(q.subtotal_cents)], ...(q.rush_cents ? [['Rush', dollars(q.rush_cents)] as [string, string]] : []),
          ...(q.discount_cents ? [[q.discount_label ?? 'Discount', `minus ${dollars(q.discount_cents)}`] as [string, string]] : []),
          ...(q.override_cents ? [['Hand-set price', dollars(q.override_cents)] as [string, string]] : []),
          ['HST', dollars(q.tax_cents)], ['Total', dollars(q.total_cents)], ['Deposit to book', q.deposit_cents ? dollars(q.deposit_cents) : 'None (under the deposit amount)']]} />
      </Section>
      <Section title="Send and book" i={2}>
        {q.status === 'pending' ? <ActForm name="sendQuote" guide="quote-send" label={q.sent_at ? 'Send the changed quote' : 'Send to the client'} hidden={{ id: q.id }} onDone={done} /> : null}
        {q.status === 'sent' ? <P quiet>{`Sent ${when(q.sent_at)}, open until ${when(q.expires_at)}: ${q.signed_at ? `signed ${when(q.signed_at)}${q.deposit_cents ? ', deposit not paid yet' : ''}` : 'not signed yet'}`}</P> : null}
        {q.status === 'sent' && !q.emailed ? <P>The last change was not emailed. The client's page already shows it.</P> : null}
        {q.status === 'sent' ? <ActForm name="sendQuote" label={q.emailed ? 'Email it again' : 'Email it now'} kind={q.emailed ? 'quiet' : undefined} hidden={{ id: q.id }} onDone={done} /> : null}
        {q.status === 'accepted' ? <Go title={`Booked as job ${q.job_number}${q.chosen_date ? ` for ${shortDay(q.chosen_date)}` : ''}`} detail={`${q.booked_by ? `Booked by ${q.booked_by}: ${q.book_reason}. ` : ''}Change its price on the job.`} onPress={() => go('StaffJob', { id: q.job_id ?? '' })} /> : null}
        {q.status === 'declined' ? <P>{`Declined${q.decline_reason ? `: ${q.decline_reason}` : ''}.`}</P> : null}
        {editable ? <ActForm name="bookQuoteNow" label="Book it now" kind="quiet" hidden={{ id: q.id }} onDone={done} fields={[
          { k: 'date', label: 'Date (optional)', type: 'date' }, { k: 'reason', label: 'Why without the client signing', max: 300, placeholder: 'Agreed on the phone', need: 'why' }]} /> : null}
        {q.status === 'sent' ? <ActForm name="withdrawQuote" label="Withdraw" kind="quiet" hidden={{ id: q.id }} onDone={done} fields={[{ k: 'reason', label: 'Reason the client reads (optional)', max: 300 }]} /> : null}
        {['expired', 'declined', 'withdrawn'].includes(q.status) ? <ActForm name="reopenQuote" label="Reopen as a draft" hidden={{ id: q.id }} onDone={done} /> : null}
      </Section>
      <Section title="Contact" i={3}><P>{q.email}</P><PhoneNumber value={q.phone} kind="quote" id={q.id} none="No phone" />{q.rewards ? <P>{staffTierLine(q.rewards)}</P> : null}{q.preferred_date ? <P quiet>Asked for {shortDay(q.preferred_date)}</P> : null}</Section>
      <Section title="History" i={4}>{q.history.length ? q.history.map((h, i) => <P key={i}>{`${h.summary} · ${when(h.at)}`}</P>) : <Empty title="Nothing yet." />}</Section>
    </Page>
  );
}
