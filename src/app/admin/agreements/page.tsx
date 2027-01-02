import Link from 'next/link';
import { Listed } from '@almash/kit/list/listed';
import { AG, AGAIN, filled, type Agreements } from '@/features/agreements/model';
import { AgreementText } from '@/features/agreements/AgreementText';
import { deskInput } from '@/features/admin/desk-ui';
import { ActionForm } from '@/features/staff/ActionForm';
import { Live } from '@/features/staff/Live';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { askAgain, askAgainStop, dropAgreement, publishAgreement, saveAgreement } from '@/server/actions/subs-staff';
import { requireAdmin } from '@/server/session';

// The text of each agreement: write, read it filled in, publish. Beside the subcontractor agreement: who signed which version.
export default async function AgreementsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const me = await requireAdmin('/admin/agreements');
  const kind = String((await searchParams).kind ?? '');
  const d = await door<Agreements>(me, 'admin_read', 'agreements', { kind: /^[a-z_]{2,60}$/.test(kind) ? kind : '' });
  const a = d.one, now = a?.versions[0], g = d.again;
  const old = g ? g.companies.filter((c) => c.version < g.version) : [];
  return (
    <>
      <Live topics={['agreements']} />
      <PageTitle title={AG.title} sub={AG.sub} />
      <nav aria-label={AG.texts} className="mb-6 flex flex-wrap gap-2">{d.list.map((l) => (
        <Link key={l.kind} href={`/admin/agreements?kind=${l.kind}`} aria-current={l.kind === a?.kind ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-md border px-4 text-sm font-semibold ${l.kind === a?.kind ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground'}`}>{l.name}{l.draft ? ' (draft)' : ''}</Link>))}</nav>
      {!a ? <Empty>That agreement was not found.</Empty> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="min-w-0 space-y-6">
            <Card title={AG.edit} action={a.draft ? <Pill value="draft" /> : undefined}>
              <p className="mb-3 text-sm text-slate-700">{a.about} {a.draft ? AG.draftBy(a.draft) : now ? `It starts as version ${now.version}.` : ''}</p>
              <ActionForm key={a.kind} action={saveAgreement} label={AG.save} hidden={{ kind: a.kind, seen: a.draft?.seen ?? '' }}>
                <label className="w-full text-sm font-semibold">{AG.editTitle}<input name="title" required maxLength={120} defaultValue={a.draft?.title ?? now?.title ?? ''} className={deskInput} /></label>
                <label className="w-full text-sm font-semibold">{AG.editBody}<textarea name="body" required rows={22} maxLength={60000} defaultValue={a.draft?.body ?? now?.body ?? ''} className={`${deskInput} py-2 leading-6`} /></label>
                <p className="w-full text-sm text-slate-700">{AG.format} {AG.legal}</p>
              </ActionForm>
              {a.draft ? <div className="mt-4"><ActionForm action={dropAgreement} label={AG.drop} tone="quiet" hidden={{ kind: a.kind }} /></div> : null}
              <details className="mt-4"><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teal-800 underline">{AG.fields}</summary>
                <ul className="mt-1 space-y-1 text-sm" data-testid="agreement-fields">{a.fields.map((f) => <li key={f.key}><code className="rounded bg-slate-100 px-1">{`{{${f.key}}}`}</code> {f.label}, like {f.example}</li>)}</ul></details>
            </Card>
            <Card title={AG.versions}>
              <ul className="divide-y divide-slate-200 text-sm" data-testid="agreement-versions">{a.versions.map((v, i) => (
                <li key={v.version} className="py-2"><details><summary className="inline-flex min-h-11 cursor-pointer items-center underline">Version {v.version}, {when(v.at)}{v.by ? `, ${v.by}` : ''}</summary>
                  <p className="mb-2 font-semibold">{v.title}</p><p className="whitespace-pre-wrap break-words text-slate-700">{v.body}</p></details>
                  <p className="text-slate-700">{AG.signed(v.signed)}{i === 0 ? ` · ${AG.current}` : ''}</p></li>))}</ul>
            </Card>
          </div>
          <div className="min-w-0 space-y-6">
            <Card title={AG.preview}>
              <p className="mb-3 text-sm text-slate-700">{AG.previewHint}</p>
              <article className="max-h-[70vh] space-y-3 overflow-y-auto rounded-lg border border-slate-200 p-4 text-sm" tabIndex={0} aria-label={AG.preview} data-testid="agreement-preview"><AgreementText blocks={filled(a.draft?.body ?? now?.body ?? '', a.fields)} /></article>
              {a.draft ? (
                <div className="mt-4"><ActionForm action={publishAgreement} label={AG.publish} hidden={{ kind: a.kind, seen: a.draft.seen }}>
                  <label className="flex min-h-11 w-full items-center gap-2 text-sm"><input type="checkbox" name="read" value="true" className="h-5 w-5" />{AG.read}</label>
                </ActionForm></div>) : null}
            </Card>
            {g ? (
              <Card title={AGAIN.title}>
                {!g.on ? <p className="text-sm">{AGAIN.off} <Link href="/admin/settings" className="underline">Open Settings</Link></p> : (
                  <div className="space-y-4">
                    <p className="text-sm" role="status">{g.ask ? AGAIN.asked(g.ask) : old.length ? AGAIN.waiting(old.length) : AGAIN.all}</p>
                    {g.ask ? <ActionForm action={askAgainStop} label={AGAIN.cancel} tone="quiet" hidden={{ id: g.ask.id }} /> : null}
                    {old.length && g.ask?.version !== g.version ? (
                      <ActionForm action={askAgain} label={AGAIN.send}>
                        <label className="w-full text-sm font-semibold">{AGAIN.what}<textarea name="what" required rows={3} maxLength={1000} className={`${deskInput} py-2`} /></label>
                        <label className="text-sm font-semibold">{AGAIN.due}<input type="date" name="due_on" required min={g.first_day} className={deskInput} /></label>
                      </ActionForm>) : null}
                    <p className="text-sm text-slate-700">{AGAIN.after(g)}</p>
                  </div>)}
                {g.companies.length ? <div className="mt-4"><Listed id="agreement-companies" filters={['Version']} by={g.companies.map((c) => ({ Company: c.name, Version: c.version < g.version ? 'Older' : 'Newest' }))}><ul className="space-y-1 text-sm" data-testid="agreement-companies">{g.companies.map((c) => (
                  <li key={c.id}><Link href={`/staff/subcontractors/${c.id}`} className="inline-flex min-h-11 items-center underline">{c.name}</Link> · {AGAIN.company(c)}</li>))}</ul></Listed></div> : null}
              </Card>) : null}
          </div>
        </div>)}
    </>
  );
}
