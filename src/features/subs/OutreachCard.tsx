import Link from 'next/link';
import { Listed } from '@almash/kit/list/listed';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, when } from '@/features/staff/ui';
import { outreachApprove, outreachBasis, outreachDo, outreachSave } from '@/server/actions/subs-staff';
import { BASIS, basisLine, OUTREACH as O, OUTREACH_STATE, type Outreach, type OutreachRow } from './program';

const input = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';
const more = 'inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teal-800 underline';

function Basis({ r, day }: { r: OutreachRow; day: string }) {
  const form = (
    <ActionForm action={outreachBasis} label={O.basisSave} tone="quiet" hidden={{ id: r.id }}>
      <label className="w-full text-sm font-semibold">{O.basis}<select key={r.basis?.basis ?? ''} name="basis" defaultValue={r.basis?.basis ?? ''} className={input}><option value="">Choose one</option>{BASIS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="w-full text-sm font-semibold">{O.source}<input name="source" defaultValue={r.basis?.source ?? ''} maxLength={500} className={input} /></label>
      <label className="text-sm font-semibold">{O.since}<input type="date" name="since" defaultValue={r.basis?.since ?? day} max={day} className={input} /></label>
      <label className="flex min-h-11 w-full items-center gap-2 text-sm"><input type="checkbox" name="no_refusal" value="true" className="h-5 w-5" />{O.refusal}</label>
    </ActionForm>);
  return r.basis ? <><p className="text-sm text-slate-700">{basisLine(r.basis)}</p><details><summary className={more}>{O.basisChange}</summary>{form}</details></> : form;
}

/** An Admin writes to crew companies we do not work with yet, one message at a time (0263). Nothing goes out without the press of a person. */
export function OutreachCard({ o }: { o: Outreach }) {
  return (
    <Card title={O.title}>
      {o.not_ready ? <p className="mb-3 text-sm" role="status">{o.not_ready} <Link href="/admin/settings" className="underline">Open Settings</Link></p> : <p className="mb-3 text-sm">{O.sub(o)}</p>}
      <p className="mb-3 text-sm text-slate-700">{O.law}</p>
      {o.rows.length === 0 ? <Empty>{O.empty}</Empty> : (
        <Listed id="outreach" filters={['State']} by={o.rows.map((r) => ({ Company: r.name, State: r.stopped ? 'Stopped' : r.messages[0] ? OUTREACH_STATE[r.messages[0].state] : 'New' }))}><ul className="divide-y divide-slate-200" data-testid="outreach">{o.rows.map((r) => {
          const draft = r.messages.find((m) => m.state === 'draft');
          return (
            <li key={r.id} data-row={r.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
              <div><h3 className="text-base font-bold text-slate-900">{r.ours ? <Link href={`/staff/subcontractors/${r.ours}`} className="underline">{r.name}</Link> : r.name}</h3>
                <p className="break-words text-sm text-slate-700">{[r.contact_name, r.email ?? 'no email address yet', r.phone].filter(Boolean).join(' · ')}{r.url ? <> · <a href={r.url} target="_blank" rel="noopener" className="underline">Website</a></> : null}</p></div>
              {r.stopped ? <p className="text-sm font-semibold">{O.stopped}</p> : r.ours || !r.email ? null : <Basis r={r} day={o.day} />}
              {r.messages.filter((m) => m.state !== 'draft').map((m) => (
                <div key={m.id} className="text-sm"><p><span className="font-semibold">{OUTREACH_STATE[m.state]}</span> · {m.subject} · {when(m.applied_at ?? m.answered_at ?? m.sent_at ?? m.approved_at)}{m.by ? ` · sent by ${m.by}` : ''}</p>{m.answer ? <p className="text-slate-700">{m.answer}</p> : null}
                  {m.state === 'waiting' ? <ActionForm action={outreachDo} label={O.back} tone="quiet" hidden={{ id: m.id, do: 'back' }} /> : null}
                  {m.state === 'sent' ? <ActionForm action={outreachDo} label={O.answered} tone="quiet" hidden={{ id: m.id, do: 'answered' }}><label className="w-full text-sm font-semibold">{O.note}<input name="note" maxLength={500} className={input} /></label></ActionForm> : null}</div>))}
              {draft ? (
                <div className="rounded-lg border border-slate-200 p-4 text-sm" data-testid="outreach-draft"><p className="font-semibold">{draft.subject}</p><p className="mt-1 whitespace-pre-wrap">{draft.body}</p>
                  <div className="mt-3 flex flex-wrap gap-3"><ActionForm action={outreachApprove} label={O.send} hidden={{ id: draft.id, seen: draft.seen }} /><ActionForm action={outreachDo} label={O.drop} tone="quiet" hidden={{ id: draft.id, do: 'drop' }} /></div></div>) : null}
              {!r.stopped && !r.ours && r.block && r.basis ? <p className="text-sm">{r.block}</p> : null}
              {!o.not_ready && !r.block ? (
                <details><summary className={more}>{draft ? 'Change the message' : 'Write a message'}</summary>
                  <ActionForm action={outreachSave} label={O.save} tone="quiet" hidden={{ id: r.id }}>
                    <label className="w-full text-sm font-semibold">{O.subject}<input name="subject" maxLength={120} defaultValue={draft?.subject ?? o.subject} className={input} /></label>
                    <label className="w-full text-sm font-semibold">{O.text}<textarea name="body" rows={6} maxLength={4000} defaultValue={draft?.body ?? o.text} className={`${input} py-2`} /></label>
                  </ActionForm></details>) : null}
              {!r.stopped && !r.ours && r.email ? <ActionForm action={outreachDo} label={O.stop} tone="quiet" hidden={{ id: r.id, do: 'stop' }} /> : null}
            </li>);
        })}</ul></Listed>)}
    </Card>
  );
}
