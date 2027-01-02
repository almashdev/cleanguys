import { stop } from '@almash/kit/time';
import { Share, View } from 'react-native';
import { Button, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { phoneText } from '../../ui/phone';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { ActForm, Go, Page, Pill, Section, useRead, when } from './parts';

// The site's /staff/disputes/[id]: one dispute, its cover letter and the evidence pack. The site prints it; the app
// shares it (mail, files, print) through the phone's share sheet.
interface Charge { id: string; label: string; amount_cents: number; tax_cents: number; evidence_status: string; note: string | null; override_reason: string | null; evidence: { photos: number; items: Array<{ kind: string; key: string | null; note: string | null; at: string }> } | null }
interface Pack {
  case: { id: string; number: string; variant: string; reason: string; amount_cents: number | null; due_at: string | null; status: string; notes: string | null; processor_id: string | null };
  letter: string; business: { name: string; legal_name: string; address: string; phone: string; email: string };
  job: { id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; start: string | null; end: string | null; crew: string | null; done_at: string | null; done_written_at?: string | null };
  client: { name: string | null; email: string; phone: string | null } | null; request: { number: string; created_at: string; source: string | null; landing: string | null } | null;
  quote: { number: string; total_cents: number; signed_at: string | null; deposit_cents: number; deposit_paid_at: string | null } | null;
  signatures: Array<{ signed_at: string; name: string | null; method: string; ip: string | null; device: string | null; content_sha256: string; subject: string }>;
  lines: Array<{ label: string; quantity: number; total_cents: number }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number; charges: Charge[]; payments: Array<{ id: string; reference: string; method: string; kind: string; status: string; amount_cents: number; card: string | null; created_at: string }>; invoices: Array<{ id: string; number: string; amount_cents: number; status: string }> };
  photos: Array<{ id: string; kind: string; at: string }>; clock: Array<{ in: string; out: string | null; minutes: number | null; place_in: unknown; place_out: unknown }>;
  notes: Array<{ body: string; at: string; crew: boolean }>; claims: Array<{ id: string; number: string; description: string; liable: string; status: string; resolution: string | null; photos: number }>;
  changes: Array<{ kind: string; note: string | null; status: string; at: string }>; notices: Array<{ template: string; subject: string; status: string; sent_at: string | null; provider: string | null; message_id: string | null; created_at: string }>;
  texts: Array<{ template: string; status: string; sent_at: string | null; outcome: string | null }>; history: { jobs: number; paid: number };
}

/** The pack as text, section by section, the same lines the page shows. */
function packLines(p: Pack): Array<[string, string[]]> {
  const c = p.case; const j = p.job;
  return [
    ['Cover letter', [`${p.business.legal_name || p.business.name}${p.business.address ? `, ${p.business.address}` : ''}`, `Re: ${c.processor_id ? `dispute ${c.processor_id}, ` : ''}job ${j.job_number}${c.amount_cents ? `, ${dollars(c.amount_cents)}` : ''}`, p.letter, ...(c.notes ? [c.notes] : [])]],
    ['1. The client and the agreement', [
      `${p.client?.name ?? 'Client'} · ${p.client?.email ?? ''} · ${p.client?.phone ? phoneText(p.client.phone) : 'no phone'}`,
      ...(p.request ? [`Quote request ${p.request.number}, sent ${when(p.request.created_at)}${p.request.source ? ` (came from ${p.request.source})` : ''}.`] : []),
      p.quote ? `Quote ${p.quote.number} for ${dollars(p.quote.total_cents)}${p.quote.signed_at ? `, signed ${when(p.quote.signed_at)}` : ', not signed'}${p.quote.deposit_paid_at ? `; deposit ${dollars(p.quote.deposit_cents)} paid ${stop(when(p.quote.deposit_paid_at))}` : '.'}` : 'No quote on this job.',
      'Signing proof:', ...(p.signatures.length ? p.signatures.map((s) => `${when(s.signed_at)} · ${s.name ?? 'signed'} (${s.method}) · network address ${s.ip ?? 'not kept'} · ${s.device ?? 'device not kept'} · document fingerprint ${s.content_sha256.slice(0, 16)}`) : ['No signature on file.']),
      'What was agreed:', ...p.lines.map((l) => `${l.label} · ${l.quantity} · ${dollars(l.total_cents)}`),
      `Earlier jobs for this client: ${p.history.jobs}, paid in full: ${p.history.paid}.`]],
    ['2. The work', [
      `${j.service} at ${[j.address?.line1, j.address?.city, j.address?.postal].filter(Boolean).join(', ') || 'no address'} on ${j.date ?? 'no date'}${j.crew ? `, by ${j.crew}` : ''}${j.done_at ? `; done ${j.done_written_at ? `${when(j.done_at)}, written down by staff ${stop(when(j.done_written_at))}` : stop(when(j.done_at))}` : '.'} Status: ${j.status.replace(/_/g, ' ')}.`,
      'Clock record:', ...(p.clock.length ? p.clock.map((t) => `In ${when(t.in)}${t.place_in ? ' (at the place)' : ''} · out ${t.out ? when(t.out) : 'open'}${t.place_out ? ' (at the place)' : ''}${t.minutes ? ` · ${t.minutes} minutes` : ''}`) : ['No clock record.']),
      `Photos (${p.photos.length}):`, ...(p.photos.length ? p.photos.map((x) => `${x.kind} photo, ${when(x.at)}`) : ['No photo on this job.']),
      ...(p.notes.length ? ['Notes:', ...p.notes.map((n) => `${when(n.at)} · ${n.crew ? 'crew' : 'staff'}: ${n.body}`)] : []),
      ...(p.changes.length ? ['Changes asked:', ...p.changes.map((n) => `${when(n.at)} · ${n.kind.replace(/_/g, ' ')} · ${n.status}${n.note ? `: ${n.note}` : ''}`)] : [])]],
    ['3. The money', [
      `Total ${dollars(p.money.total_cents)} · paid ${dollars(p.money.paid_cents)} · left ${dollars(p.money.balance_cents)}`,
      'Payments:', ...(p.money.payments.length ? p.money.payments.map((y) => `${when(y.created_at)} · ${dollars(y.amount_cents)} · ${y.kind === 'manual' ? y.method : y.card ?? 'card'} · ${y.status} · ${y.reference}`) : ['No payment.']),
      'Charges and their evidence:', ...(p.money.charges.length ? p.money.charges.flatMap((x) => [`${x.label} · ${dollars(x.amount_cents + x.tax_cents)} · evidence: ${x.evidence_status.replace(/_/g, ' ')}${x.override_reason ? ` (Admin override: ${x.override_reason})` : ''}${x.note ? ` · ${x.note}` : ''}`,
        ...(x.evidence?.items ?? []).map((e) => `  ${when(e.at)} · ${e.kind === 'note' ? e.note : 'photo'}`)]) : ['No extra charge.']),
      ...(p.claims.length ? ['Damage claims:', ...p.claims.map((d) => `${d.number} · ${d.status} · liable: ${d.liable} · ${d.photos} photos · ${d.description}${d.resolution ? ` Outcome: ${d.resolution}` : ''}`)] : [])]],
    ['4. What the client was told', [
      ...(p.notices.length ? p.notices.map((n) => `${when(n.created_at)} · ${n.subject || n.template.replace(/_/g, ' ')} · ${n.status}${n.sent_at ? ` ${when(n.sent_at)}` : ''}${n.message_id ? ` · ${n.provider} id ${n.message_id}` : ''}`) : ['No email on record for this job.']),
      ...(p.texts.length ? ['Texts:', ...p.texts.map((t) => `${t.template.replace(/_/g, ' ')} · ${t.status}${t.sent_at ? ` ${when(t.sent_at)}` : ''}${t.outcome ? ` · ${t.outcome}` : ''}`)] : [])]]
  ];
}

export function StaffDispute({ params }: ScreenProps) {
  const go = useGo();
  const r = useRead<Pack | null>('dispute_pack', { id: params.id ?? '' }); const p = r.data;
  if (!p) return <Page title="Dispute" loading={r.loading} error={r.error ?? (r.loading ? null : 'That dispute was not found.')} reload={r.reload} />;
  const c = p.case; const j = p.job; const done = () => r.reload();
  const sections = packLines(p);
  return (
    <Page title={`Dispute ${c.number}`} sub={`Job ${j.job_number} · ${c.reason.replace(/_/g, ' ')}${c.amount_cents ? ` · ${dollars(c.amount_cents)}` : ''}${c.due_at ? ` · due ${when(c.due_at)}` : ''}`}>
      <Pill value={c.status} />
      <Button title="Share the pack to print or save it" onPress={() => Share.share({ title: `Dispute ${c.number}`, message: sections.map(([t, ls]) => `${t}\n${ls.join('\n')}`).join('\n\n') })} />
      {c.status === 'open' ? <ActForm name="setDispute" label="Mark as sent" hidden={{ id: c.id, status: 'submitted' }} onDone={done} /> : null}
      {c.status === 'submitted' ? <><ActForm name="setDispute" label="We won" kind="quiet" hidden={{ id: c.id, status: 'won' }} onDone={done} /><ActForm name="setDispute" label="We lost" kind="quiet" hidden={{ id: c.id, status: 'lost' }} onDone={done} /></> : null}
      <Go title={`Open job ${j.job_number}`} onPress={() => go('StaffJob', { id: j.id })} />
      {sections.map(([title, lines], i) => (
        <Section key={title} title={title} i={i}>
          {lines.length ? lines.map((t, k) => <P key={k}>{t}</P>) : <Empty title="Nothing here." />}
          {i === 0 ? <View style={{ gap: space.s }}><ActForm name="setDispute" label="Save notes" kind="quiet" hidden={{ id: c.id }} onDone={done} fields={[{ k: 'notes', label: 'Notes added to the letter', type: 'area', init: c.notes ?? '', max: 4000 }]} /></View> : null}
          {i === 2 ? <P quiet>The photos themselves are on the job page: share them from there with the pack.</P> : null}
        </Section>))}
    </Page>
  );
}
