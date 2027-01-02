import Link from 'next/link';
import { Listed } from '@almash/kit/list/listed';
import { ADMIN_COPY } from '@/features/admin/copy';
import { DeskSearch } from '@/features/admin/desk-ui';
import type { MergePreview, Merges, MergeSide } from '@/features/admin/merge';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, when } from '@/features/staff/ui';
import { dateTo } from '@/lib/clock';
import { door, Refusal } from '@/lib/db';
import { phoneText } from '@/lib/phone';
import { mergeAccounts, undoMerge } from '@/server/actions/merge';
import { requireAdmin } from '@/server/session';

const C = ADMIN_COPY.merge;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const btn = 'inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900';
function Side({ s }: { s: MergeSide }) {
  return (
    <div className="min-w-0 text-sm">
      <p className="font-semibold text-slate-900">{s.name ?? s.email}</p>
      <p className="break-words">{[s.email, ...s.addresses].join(', ')}{s.phone ? <> · <span className="whitespace-nowrap">{phoneText(s.phone)}</span></> : ''}</p>
      <p className="text-slate-700">{[s.company, s.city, `${s.jobs} job${s.jobs === 1 ? '' : 's'}`, `${C.since} ${dateTo(s.since)}`].filter(Boolean).join(' · ')}</p>
    </div>);
}

// Two accounts of one person: find them, read what changes, press. Every merge is listed, with its way back.
export default async function MergePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireAdmin('/admin/merge'), sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 80), keep = UUID.test(sp.keep ?? '') ? sp.keep! : '', gone = UUID.test(sp.gone ?? '') ? sp.gone! : '';
  let refused = '', v: MergePreview | null = null;
  const d = await door<Merges>(me, 'admin_read', 'account_merges', { q });
  // one account chosen: its card says whose other account is looked for
  if (keep && gone) try { v = await door<MergePreview>(me, 'admin_read', 'account_merge_preview', { keep, gone }); } catch (e) { if (!(e instanceof Refusal)) throw e; refused = e.message; }
  const found = d.found.filter((x) => x.id !== keep);
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      {sp.done ? <p role="status" className="mb-4 rounded-md bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{C.done}</p> : null}
      <div className="space-y-6">
        {refused ? <Refused why={refused} /> : null}
        {v ? (
          <Card title={C.look}>
            <div className="space-y-5" data-testid="merge-preview">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-md border-2 border-teal-700 p-3"><p className="mb-1 text-sm font-bold text-teal-900">{C.kept}</p><Side s={v.keep} /></div>
                <div className="rounded-md border border-slate-300 p-3"><p className="mb-1 text-sm font-bold text-slate-900">{C.gone}</p><Side s={v.gone} /></div>
              </div>
              <Link href={`/admin/merge?keep=${gone}&gone=${keep}`} className={btn}>{C.swap}</Link>
              <div><h3 className="text-sm font-bold">{C.moves}</h3><p className="text-sm">{v.moves.length ? v.moves.map((m) => `${m.n} ${m.label}`).join(', ') : C.nothing}</p></div>
              {v.fills.length ? <div><h3 className="text-sm font-bold">{C.fills}</h3><p className="text-sm">{v.fills.join(', ')}</p></div> : null}
              <div className="rounded-md bg-amber-50 p-3"><h3 className="text-sm font-bold">{C.checks}</h3><ul className="list-disc space-y-1 pl-5 text-sm">{[...v.warnings, C.signIn].map((w) => <li key={w}>{w}</li>)}</ul></div>
              <ActionForm action={mergeAccounts} label={C.go} hidden={{ keep, gone, fingerprint: v.fingerprint }} />
            </div>
          </Card>
        ) : (
          <Card title={keep ? `${C.step2} ${sp.who?.slice(0, 120) || 'this client'}` : C.find}>
            <DeskSearch action="/admin/merge" label={C.find} hint={C.findHint} q={q} button={C.search} clear={C.clear} keep={keep ? { keep, who: sp.who?.slice(0, 120) ?? '' } : {}} />
            {q ? found.length ? <ul className="divide-y divide-slate-100" data-testid="merge-found" aria-label={C.results}>{found.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><Side s={x} />
                <Link className={btn} href={keep ? `/admin/merge?keep=${keep}&gone=${x.id}` : `/admin/merge?keep=${x.id}&who=${encodeURIComponent(x.name ?? x.email)}`}>{keep ? C.into : C.keep}<span className="sr-only">: {x.email}</span></Link></li>))}</ul> : <Empty>{C.noneFound}</Empty> : null}
          </Card>)}
        {v || keep ? null : (
          <Card title={C.pairs}>{d.pairs.length ? <ul className="divide-y divide-slate-100" data-testid="merge-pairs">{d.pairs.map((x) => (
            <li key={x.keep.id + x.gone.id} className="space-y-3 py-3"><p className="text-sm font-semibold text-slate-800">{x.why}</p><div className="grid gap-3 sm:grid-cols-2"><Side s={x.keep} /><Side s={x.gone} /></div>
              <Link className={btn} href={`/admin/merge?keep=${x.keep.id}&gone=${x.gone.id}`}>{C.look}<span className="sr-only">: {x.keep.email}, {x.gone.email}</span></Link></li>))}</ul> : <Empty>{C.noPairs}</Empty>}</Card>)}
        <Card title={C.past}>{d.merges.length ? <Listed id="account-merges" order="newest" filters={['State']} by={d.merges.map((m) => ({ Account: m.kept, Merged: dateTo(m.at), State: m.undone_at ? C.wasUndone : 'Merged' }))}><ul className="divide-y divide-slate-100" data-testid="merges">{d.merges.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div className="min-w-0"><p className="break-words font-semibold">{m.gone} into {m.kept}</p><p className="text-slate-700">{when(m.at)}{m.by ? ` by ${m.by}` : ''} · {m.rows} {m.rows === 1 ? 'record' : 'records'} moved{m.undone_at ? ` · ${C.wasUndone} ${when(m.undone_at)}${m.undone_by ? ` by ${m.undone_by}` : ''}` : ''}</p></div>
            {m.can_undo ? <ActionForm action={undoMerge} label={C.undo} tone="quiet" hidden={{ id: m.id }} /> : null}
          </li>))}</ul></Listed> : <Empty>{C.noPast}</Empty>}</Card>
      </div>
    </>);
}
