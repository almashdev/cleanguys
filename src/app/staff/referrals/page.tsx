import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { CopyTag } from '@/features/checks/CopyTag';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { addReferralPartner, changeReferralPartner, decideFinderPayout, prepareReferralPayout } from '@/server/actions/referrals';
import { requireStaff } from '@/server/session';
import { Phone } from '@/features/staff/Phone';

interface Row { id: string; name: string; kind: string; code: string; link: string; active: boolean; leads: number; jobs: number; earned_cents: number; sent_cents: number; preparing_cents: number; owed_cents: number; companies: number; companies_active: number }
interface One extends Row { email: string; phone: string | null; lines: Array<{ id: string; at: string; job_id: string | null; crew_lead_id: string | null; job_number: string; base_cents: number; rate_bp: number; cents: number }>;
  payouts: Array<{ id: string; reference: string; cents: number; status: string; eligible_at: string; sent_at: string | null; why: string | null }> }
const KIND: Record<string, string> = { realtor: 'Realtor', property_manager: 'Property manager', cleaner: 'Cleaner', other: 'Other', crew_finder: 'Crew company finder' };
const input = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2';
const signed = (c: number) => (c < 0 ? `-${dollars(-c)}` : dollars(c));

// Referral partners: people who send clients. Sales add them, Finance prepare what they are owed.
export default async function Referrals({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const me = await requireStaff('/staff/referrals');
  const { id } = await searchParams;
  let d: { rate_bp: number; min_cents: number; limit_cents: number; finders_on: boolean; finder_fee_cents: number; rows: Row[]; one: One | null };
  try { d = await door(me, 'staff_read', 'referrals', id ? { id } : {}); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const sales = me.role === 'sales' || me.role === 'admin', finance = me.role === 'finance' || me.role === 'admin', o = d.one, finds = o?.kind === 'crew_finder';
  const kinds = Object.entries(KIND).filter(([k]) => k !== 'crew_finder' || d.finders_on);
  return (
    <>
      <PageTitle title="Referral partners" sub={`They earn ${d.rate_bp / 100}% of a new client's job before tax, once it is done and paid.${d.finders_on ? ` A crew company finder earns ${dollars(d.finder_fee_cents)} for each company that becomes active.` : ''}`} />
      <div className="space-y-6">
        {o ? (
          <Card title={o.name} action={<Pill value={o.active ? 'active' : 'paused'} />}>
            <div data-testid="referral-one" className="space-y-5 text-sm">
              <div>{KIND[o.kind]} · <a className="underline" href={`mailto:${o.email}`}>{o.email}</a>{o.phone ? <> · <Phone value={o.phone} kind="partner" id={o.id} /></> : null}</div>
              {finds ? <p>{o.companies === 1 ? '1 company' : `${o.companies} companies`} handed over. {sales ? <Link className="underline" href="/staff/crew-leads">Crew companies to call</Link> : null}</p> : <p>Link for clients: <CopyTag tag={o.link} /></p>}
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([finds ? ['Active', o.companies_active] : ['Leads', o.leads], ['Earned', signed(o.earned_cents)], ['Paid out', dollars(o.sent_cents)], ['Owed', signed(o.owed_cents)]] as const).map(([k, x]) => <div key={k}><dt className="text-slate-700">{k}</dt><dd className="text-lg font-bold">{x}</dd></div>)}</dl>
              {finance ? o.owed_cents >= Math.max(d.min_cents, 1) ? me.role !== 'admin' && o.owed_cents > d.limit_cents ? <p className="font-semibold">An Admin prepares this one.</p> : <ActionForm action={prepareReferralPayout} label="Prepare the payout" hidden={{ id: o.id, cents: String(o.owed_cents), kind: o.kind }} />
                : <p>{o.owed_cents < 0 ? 'A refund came after a payout. The next commissions make it up.' : `Payouts start at ${dollars(d.min_cents)}.`}</p> : null}
              {sales ? <div className="flex flex-wrap gap-3">
                <ActionForm action={changeReferralPartner} label="Send a new private link" tone="quiet" hidden={{ id: o.id, do: 'new_link' }} />
                <ActionForm action={changeReferralPartner} label={o.active ? 'Pause' : 'Resume'} tone="quiet" hidden={{ id: o.id, do: o.active ? 'pause' : 'resume' }} />
              </div> : null}
              <div><h3 className="font-bold">Statement</h3>
                {o.lines.length ? <ul className="mt-1 divide-y divide-slate-100">{o.lines.map((e) => <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{e.job_id ? <Link className="underline" href={`/staff/jobs/${e.job_id}`}>{e.job_number}</Link> : sales && e.crew_lead_id ? <Link className="underline" href={`/staff/crew-leads?id=${e.crew_lead_id}`}>{e.job_number}</Link> : e.job_number} · {when(e.at)} · {!e.job_id ? 'the company is active' : e.cents < 0 ? 'taken back after a refund' : `${e.rate_bp / 100}% of ${dollars(e.base_cents)}`}</span><span className="font-semibold">{signed(e.cents)}</span></li>)}</ul> : <Empty>Nothing earned yet.</Empty>}</div>
              {o.payouts.length ? <div><h3 className="font-bold">Payouts</h3><ul className="mt-1 divide-y divide-slate-100">{o.payouts.map((y) => <li key={y.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{y.reference} · <Pill value={y.status} /> · {y.why ?? (y.sent_at ? `sent ${when(y.sent_at)}` : `goes from ${when(y.eligible_at)}`)}</span><span className="font-semibold">{dollars(y.cents)}</span>
                {finds && y.status === 'held' && me.role === 'admin' ? <span className="flex w-full flex-wrap items-end gap-3" data-testid="finder-payout"><ActionForm action={decideFinderPayout} label="Approve it" hidden={{ id: y.id, do: 'approve' }} />
                  <ActionForm action={decideFinderPayout} label="Cancel it" tone="quiet" hidden={{ id: y.id, do: 'cancel' }}><label className="font-semibold">Why<input name="reason" required maxLength={300} className={`${input} w-56`} /></label></ActionForm></span> : null}</li>)}</ul></div> : null}
            </div>
          </Card>) : id ? <Empty>That partner was not found.</Empty> : null}
        <Card title={`Partners (${d.rows.length})`}>
          {d.rows.length ? <Listed id="referral-partners" filters={['Kind', 'Status']} by={d.rows.map((r) => ({ Name: r.name, Kind: KIND[r.kind], Status: r.active ? 'Active' : 'Paused' }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="referral-list">{d.rows.map((r) => (
            <li key={r.id}><Link href={`/staff/referrals?id=${r.id}`} aria-current={r.id === id ? 'true' : undefined} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:underline">
              <span><span className="font-semibold">{r.name}</span> · {KIND[r.kind]} · {r.code}{r.active ? '' : ' · paused'}</span>
              <span>{r.kind === 'crew_finder' ? `${r.companies === 1 ? '1 company' : `${r.companies} companies`} · ${r.companies_active} active` : `${r.leads === 1 ? '1 lead' : `${r.leads} leads`} · ${r.jobs === 1 ? '1 paid job' : `${r.jobs} paid jobs`}`} · owed <span className="font-semibold">{signed(r.owed_cents)}</span></span></Link></li>))}</ul></Listed> : <Empty>No partner yet. Add the first one below.</Empty>}
        </Card>
        {sales ? <Card title="Add a partner">
          <p className="mb-3 text-sm text-slate-700">Add someone who agreed to take part. They get their link, code and private page by email.</p>
          <ActionForm action={addReferralPartner} label="Add and send the link">
            <label className="text-sm font-semibold">Name<input name="name" maxLength={120} autoComplete="off" className={`${input} w-56`} /></label>
            <label className="text-sm font-semibold">Kind<select name="kind" className={input}>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="text-sm font-semibold">Email<input name="email" type="email" maxLength={200} autoComplete="off" className={`${input} w-64`} /></label>
            <label className="text-sm font-semibold">Phone (optional)<input name="phone" type="tel" maxLength={40} autoComplete="off" className={`${input} w-44`} /></label>
          </ActionForm>
        </Card> : null}
      </div>
    </>
  );
}
