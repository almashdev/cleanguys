import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { Answering } from '@/features/staff/Answering';
import { addLeadNote, callLead, callResult, claimLead, declineRequest, draftQuote, sendFinishLink, addLeadAddress, emailLead, mergeLead, quoteLead, referLeadAsSub, releaseLead, setLeadStatus, skipLeadCall } from '@/server/actions/staff';
import { tagReferral } from '@/server/actions/referrals';
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box';
import '@almash/kit/ui/lead-email.css';
import { CallResult } from '@almash/kit/leads/call';
import { nextLine } from '@almash/kit/leads';
import '@almash/kit/leads/leads.css';
import { dateTo } from '@/lib/clock';
import { dollars } from '@/lib/money';
import { requireStaff } from '@/server/session';
import { CallCard } from '@/features/meetings/StaffCalls';
import type { CallsOf } from '@/features/meetings/model';
import { RequestBits, type RequestInfo } from '@/features/quote/RequestBits';
import { staffTierLine, type RewardStatus } from '@/features/client/rewards';
import { Phone } from '@/features/staff/Phone';
import { covered } from '@/lib/phone';

interface Detail {
  meeting: CallsOf;
  rewards: RewardStatus | null; text_follow?: string | null; hot?: string | null; follow_up_at?: string | null; quote_services?: Array<{ slug: string; name: string }> | null;
  id: string; created_at: string; status: string; form: string; name: string | null; email: string | null; phone: string | null; city: string | null; postal: string | null; service: string | null;
  source_detail: string | null; search_terms: string | null; landing: string | null; campaign: string | null; referred_by: string | null; merged_into: string | null;
  duplicate_of: { id: string; name: string | null; created_at: string; status: string } | null; repeats: Array<{ id: string; created_at: string; form: string }>;
  owner_id: string | null; owner_name: string | null; in_service_area: boolean | null; message: string | null; next_step: string | null;
  requests: Array<RequestInfo & { id: string; number: string; status: string; service: string; property_type: string; address: string | null; city: string | null; postal: string | null; in_service_area: boolean | null; preferred_date: string | null; notes: string | null; created_at: string; quote: { id: string; status: string; total_cents: number } | null }>;
  notes: Array<{ id: string; body: string; at: string; by: string | null }>;
  todos: Array<{ id: string; title: string; due_at: string | null; done_at: string | null }>;
  history: Array<{ from: string | null; to: string; at: string; by: string | null }>;
  visits: Array<{ at: string; kind: string; path: string }>;
  /** 0250: when it is open to this person, the waves, and until when the owner has it. 0251: what comes before the first email. */
  opens_at: string | null; claim_until: string | null; waves: Array<{ name: string; wave: number; opens_at: string }> | null;
  call_left: 'take' | 'call' | null; call_skipped: { why: string; by: string | null; at: string } | null;
}
const HOMES = [['house', 'House'], ['townhouse', 'Townhouse'], ['condo', 'Condo'], ['commercial', 'Commercial'], ['other', 'Other']] as const;
const NEXT: Record<string, string[]> = { new: ['contacted', 'qualified', 'quoted', 'lost', 'spam'], contacted: ['qualified', 'quoted', 'won', 'lost'], qualified: ['quoted', 'won', 'lost'], quoted: ['won', 'lost'], lost: ['contacted'], spam: ['new'], won: [] };

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ call?: string }> }) {
  const me = await requireStaff('/staff/leads');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  let l: Detail | null = null;
  try { l = await door<Detail | null>(me, 'staff_read', 'lead', { id }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  if (!l && me.role === 'sales') return <><p className="crumbs mb-2 text-sm"><Link href="/staff/leads" className="text-teal-800 underline">Leads</Link></p><PageTitle title="This lead is with a colleague" sub="It is with another salesperson, or it was removed. An Admin can give it to you." /></>;
  if (!l) notFound();
  const next = NEXT[l.status] ?? [], again = nextLine(l), open = ['new', 'contacted', 'qualified', 'quoted'].includes(l.status);
  return (
    <>
      <p className="crumbs mb-2 text-sm"><Link href="/staff/leads" className="text-teal-800 underline">Leads</Link> / {l.name ?? 'Lead'}</p>
      <PageTitle title={l.name ?? 'No name given'} sub={`${l.form === 'quote' ? 'Quote request' : l.form === 'unfinished' ? 'Unfinished form' : 'Message'} received ${when(l.created_at)}`} />
      {(await searchParams).call === 'no' ? <p role="alert" className="mb-6 text-sm font-semibold text-red-700">The call result was not saved. The lead may have changed: look at its status, then try again.</p> : null}
      {open && l.form === 'unfinished' ? <p className="mb-6 text-sm" data-testid="unfinished">They left their contact in a form and did not send it. Reach out once: say who you are, ask if something was unclear, and offer to finish it with them.</p> : null}
      {open && l.form === 'unfinished' && l.email && l.status !== 'quoted' && (me.role === 'sales' || me.role === 'admin') ? <div className="mb-6"><ActionForm action={sendFinishLink} label="Email the link to finish" tone="quiet" hidden={{ id: l.id }} /></div> : null}
      {l.duplicate_of && !l.merged_into ? (
        <div role="status" data-testid="lead-repeat" className="mb-6 rounded-xl border-2 border-amber-400 bg-amber-50 p-5 text-sm">
          <p className="font-semibold">This looks like a repeat of <Link className="underline" href={`/staff/leads/${l.duplicate_of.id}`}>{l.duplicate_of.name ?? 'an earlier lead'}, received {when(l.duplicate_of.created_at)}</Link> (same email or phone).</p>
          <div className="mt-3"><ActionForm action={mergeLead} label="Merge into the earlier lead" hidden={{ id: l.id }} /></div>
        </div>) : null}
      {l.repeats?.length ? <p className="mb-6 text-sm" role="status">This person wrote again: {l.repeats.map((r, i) => <Link key={r.id} className="mr-2 underline" href={`/staff/leads/${r.id}`}>repeat {i + 1}, {when(r.created_at)}</Link>)}</p> : null}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {/* density-allow: most cards show only at their own step of the lead */}
          <Card title="Next step" action={<Pill value={l.status} />}>
            {l.owner_id ? <div className="mb-3 space-y-2 text-sm text-slate-700"><p>Owner: {l.owner_name}</p>
                {l.claim_until ? <p data-testid="claim-until">{l.owner_id === me.id ? 'Yours' : 'Theirs'} until {when(l.claim_until)}. A call, an email, a quote or a note keeps it.</p> : null}
                {open && (l.owner_id === me.id || me.role === 'admin') ? <ActionForm action={releaseLead} label="Give it back" tone="quiet" hidden={{ id: l.id }} /> : null}</div>
              : l.opens_at ? <p className="mb-4 text-sm font-semibold" data-testid="opens-at">It is with other people first. It is open to you {when(l.opens_at)}.</p>
              : <div className="mb-4"><ActionForm action={claimLead} label="Take this lead" hidden={{ id: l.id }} /></div>}
            {l.waves?.length ? <p className="mb-4 text-sm text-slate-700" data-testid="lead-waves">Turns: {l.waves.map((w) => `${w.name} ${when(w.opens_at)}`).join(', ')}</p> : null}
            {l.call_left && !l.opens_at ? (
              <div className="mb-4 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950" data-testid="call-first">
                <p className="font-semibold">{l.call_left === 'take' ? 'Take this lead and call first.' : 'Call first.'} Save what came of the call. Then you can email them or send a quote.</p>
                {l.call_left === 'take' ? null : <details className="mt-1"><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">I cannot call now</summary>
                  <div className="mt-2"><ActionForm action={skipLeadCall} label="Write without a call" tone="quiet" hidden={{ id: l.id }}>
                    <label className="w-full text-sm font-semibold">Why (only staff read it)<input name="why" required minLength={3} maxLength={300} className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2" /></label>
                  </ActionForm></div></details>}
              </div>) : null}
            {l.call_skipped ? <p className="mb-3 text-sm text-slate-700">Written to without a call. {l.call_skipped.by ?? 'Staff'}, {when(l.call_skipped.at)}: {l.call_skipped.why}</p> : null}
            {l.phone && !covered(l.phone) && l.owner_id ? <div className="mb-4"><ActionForm action={callLead} label="Call on the shared line" hidden={{ id: l.id }} /></div> : null}
            {l.text_follow ? <p className="mb-3 text-sm text-slate-700" data-testid="text-follow">{l.text_follow}</p> : null}
            {again ? <p className="mb-3 text-sm font-semibold">{again}.</p> : null}
            {l.phone && open && (me.role === 'sales' || me.role === 'admin') ? <div className="mb-4"><CallResult id={l.id} act={callResult} /></div> : null}
            {next.length ? (
              <ActionForm action={setLeadStatus} label="Save status" hidden={{ id: l.id }}>
                <label className="text-sm font-semibold">Move to<select name="status" className="mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2">{next.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}</select></label>
                <label className="text-sm font-semibold">Next step (optional)<input name="next_step" maxLength={200} defaultValue={l.next_step ?? ''} className="mt-1 block min-h-11 w-64 max-w-full rounded-md border border-slate-300 px-2" /></label>
              </ActionForm>
            ) : <p className="text-sm text-slate-700">This lead is closed as {l.status}.</p>}
          </Card>
          {me.role === 'sales' || me.role === 'admin' ? <CallCard m={l.meeting} hidden={{ lead_id: l.id }} back={`/staff/leads/${l.id}`} first={(l.name ?? '').split(' ')[0] ?? ''} /> : null}
          <Card title="Contact">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-700">Phone</dt><dd className="font-semibold"><Phone value={l.phone} kind="lead" id={l.id} /></dd></div>
              <div><dt className="text-slate-700">Email</dt><dd className="font-semibold">{l.email || me.role === 'sales' || me.role === 'admin' ? <Answering conv={`lead:${l.id}`}><LeadEmailBox to={l.email} add={addLeadAddress.bind(null, l.id)} send={emailLead.bind(null, l.id)} /></Answering> : 'Not given'}</dd></div>
              <div><dt className="text-slate-700">City</dt><dd className="font-semibold">{[l.city, l.postal].filter(Boolean).join(', ') || 'Not given'}</dd></div>
              <div><dt className="text-slate-700">Service area</dt><dd className="font-semibold">{l.in_service_area === true ? 'Inside' : l.in_service_area === false ? 'Outside the service area' : 'Not known yet'}</dd></div>
              {l.rewards ? <div><dt className="text-slate-700">Rewards</dt><dd className="font-semibold" data-testid="client-tier">{staffTierLine(l.rewards)}</dd></div> : null}
            </dl>
            {l.message ? <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{l.message}</p> : null}
            <p className="mt-3 text-sm"><Link className="font-semibold underline" href={`/staff/inbox?c=lead:${l.id}`}>Open the conversation</Link></p>
          </Card>
          {l.quote_services && (me.role === 'sales' || me.role === 'admin') ? (
            <Card title="Make a quote">
              {l.email ? (
                <ActionForm action={quoteLead} label="Build the quote" hidden={{ id: l.id }}>
                  <label className="text-sm font-semibold">Service<select name="service" required defaultValue="" className="mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2"><option value="" disabled>Choose a service</option>{l.quote_services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></label>
                  <label className="text-sm font-semibold">Property<select name="property_type" defaultValue="house" className="mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2">{HOMES.map(([v, w]) => <option key={v} value={v}>{w}</option>)}</select></label>
                </ActionForm>) : <p className="text-sm text-slate-700">The quote is sent by email. Save their email address under Contact first.</p>}
              <p className="mt-3 text-sm text-slate-700">The quote opens as a draft. The client gets it when you send it.</p>
            </Card>) : null}
          {l.requests.map((r) => (
            <Card key={r.id} title={`Quote request ${r.number}`} action={<Pill value={r.status} />}>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-slate-700">Property</dt><dd className="font-semibold">{HOMES.find(([v]) => v === r.property_type)?.[1] ?? r.property_type}</dd></div>
                <div><dt className="text-slate-700">Address</dt><dd className="font-semibold">{[r.address, r.city, r.postal].filter(Boolean).join(', ') || 'Not given'}</dd></div>
                <div><dt className="text-slate-700">Preferred date</dt><dd className="font-semibold">{r.preferred_date ? dateTo(`${r.preferred_date}T12:00:00-05:00`) : 'Not given'}</dd></div>
              </dl>
              <div className="mt-4"><RequestBits r={r} /></div>
              {r.notes ? <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{r.notes}</p> : null}
              <div className="mt-4">{r.quote ? <p className="text-sm">Quote: <Link href={`/staff/quotes/${r.quote.id}`} className="font-semibold underline">{r.quote.status === 'pending' ? 'draft' : r.quote.status}{r.quote.total_cents ? `, ${dollars(r.quote.total_cents)}` : ''}</Link></p>
                : <ActionForm action={draftQuote} label="Build the quote" hidden={{ request_id: r.id }} />}</div>
              {!r.quote && r.status === 'requested' && (me.role === 'sales' || me.role === 'admin') ? (
                <details className="mt-3 text-sm"><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-800 underline">We cannot do this one</summary>
                  <div className="mt-2"><ActionForm action={declineRequest} label="Decline the request" tone="quiet" hidden={{ id: l.id, request_id: r.id }}>
                    <label className="w-full text-sm font-semibold">Reason (the client reads it)<textarea name="message" required rows={2} maxLength={1000} className="mt-1 block w-full rounded-md border border-slate-300 p-2" /></label>
                  </ActionForm></div></details>) : null}
            </Card>
          ))}
          <Card title="Notes">
            <ActionForm action={addLeadNote} label="Save note" hidden={{ id: l.id }}>
              <label className="w-full text-sm font-semibold">Add a note<textarea name="body" rows={2} maxLength={2000} className="mt-1 block w-full rounded-md border border-slate-300 p-2" /></label>
            </ActionForm>
            <ul className="mt-4 divide-y divide-slate-100">{l.notes.map((n) => <li key={n.id} className="py-2 text-sm"><p className="whitespace-pre-wrap">{n.body}</p><p className="text-xs text-slate-700">{n.by ?? 'Staff'} · {when(n.at)}</p></li>)}</ul>
          </Card>
        </div>
        <div className="min-w-0 space-y-6">
          <Card title="Where this lead came from">
            <dl className="space-y-1 text-sm" data-testid="lead-source">
              <div><dt className="inline font-semibold">Source: </dt><dd className="inline">{l.source_detail ?? 'Not known'}</dd></div>
              {l.hot ? <div><dt className="inline font-semibold">Why now: </dt><dd className="inline" data-testid="lead-hot">{l.hot}</dd></div> : null}
              <div><dt className="inline font-semibold">Search words: </dt><dd className="inline">{l.search_terms ?? 'Not given by the search site'}</dd></div>
              <div><dt className="inline font-semibold">Landing page: </dt><dd className="inline break-all">{l.landing ?? 'Not known'}</dd></div>
              {l.campaign ? <div><dt className="inline font-semibold">Listing or campaign: </dt><dd className="inline">{l.campaign}</dd></div> : null}
              {l.referred_by ? <div><dt className="inline font-semibold">Referred by: </dt><dd className="inline" data-testid="lead-referred">{l.referred_by}</dd></div> : null}
            </dl>
            {!l.referred_by && !l.merged_into && (me.role === 'sales' || me.role === 'admin') ? <div className="mt-4"><ActionForm action={tagReferral} label="Add the referral" tone="quiet" hidden={{ id: l.id }}>
              <label className="text-sm font-semibold">Referral code<input name="code" maxLength={6} autoComplete="off" className="mt-1 block min-h-11 w-28 rounded-md border border-slate-300 px-2 uppercase" /></label></ActionForm></div> : null}
          </Card>
          {l.email && l.owner_id && ['new', 'contacted', 'qualified'].includes(l.status) ? (
            <Card title="A contractor, not a client?">
              <p className="mb-3 text-sm text-slate-700">If this person runs a crew and wants work, send them the subcontractor application with their details already filled in. The lead closes as referred.</p>
              <ActionForm action={referLeadAsSub} label="Send the application" tone="quiet" hidden={{ id: l.id }} />
            </Card>) : null}
          <Card title="To do">{l.todos.length ? <ul className="space-y-2 text-sm">{l.todos.map((t) => <li key={t.id}>{t.done_at ? 'Done: ' : ''}{t.title}{!t.done_at && t.due_at ? ` · due ${when(t.due_at)}` : ''}</li>)}</ul> : <Empty>No To-dos for this lead.</Empty>}</Card>
          <Card title="History">{l.history.length ? <ul className="space-y-2 text-sm">{l.history.map((h, i) => <li key={i}>{h.from ?? 'start'} to {h.to} · {h.by ?? 'system'} · {when(h.at)}</li>)}</ul> : <Empty>No status change yet.</Empty>}</Card>
          <Card title="On the site">{l.visits.length ? <ul className="space-y-1 text-sm">{l.visits.slice(0, 15).map((v, i) => <li key={i}><span className="text-slate-700">{when(v.at)}</span> {v.kind.replace(/_/g, ' ')} {v.path}</li>)}</ul> : <Empty>No visit is linked to this lead.</Empty>}</Card>
        </div>
      </div>
    </>
  );
}
