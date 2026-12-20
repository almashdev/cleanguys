import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { decideSocialPost } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { env } from '@/lib/env';

// The social plan (almash REQ-008): next month's posts are written for each channel on the plan day and wait here.
// Sales (or an Admin) edit, write again, approve or set aside each one; a post is marked posted only after approval.
interface Post { id: string; channel: string; day: string; time: string; pillar: string; format: string; caption: string; path: string | null; status: string; by: string | null; posted_url: string | null }
interface Data { month: string; months: string[]; counts: Record<string, number>; formats: Record<string, number>; rows: Post[] }
const CHANNEL: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', x: 'X' };
const FORMAT: Record<string, string> = { photo: 'Photo', carousel: 'Carousel', video: 'Video' };
const STATE: Record<string, string> = { draft: 'to approve', approved: 'approved', rejected: 'not used', posted: 'posted' };
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';
const monthName = (m: string) => new Date(`${m}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export default async function SocialPlan({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireStaff('/staff/social');
  const sp = await searchParams;
  let d: Data;
  try { d = await door<Data>(me, 'staff_read', 'social', /^\d{4}-\d{2}-\d{2}$/.test(sp.month ?? '') ? { month: sp.month } : {}); } catch (e) { if (e instanceof Refusal) return <Empty>{e.message}</Empty>; throw e; }
  const drafts = d.rows.filter((r) => r.status === 'draft');
  const mix = Object.entries(d.formats).map(([k, n]) => `${n} ${(FORMAT[k] ?? k).toLowerCase()}`).join(', ');
  return (
    <>
      <PageTitle title={`Social plan: ${monthName(d.month)}`} sub="Next month's posts are written on the plan day for each channel. Edit, write again, approve or set aside each one. Post the approved ones at their time, then paste the link here." />
      <div className="space-y-6">
        <Card title="This month">
          <p className="text-sm">{d.counts.draft ?? 0} to approve · {d.counts.approved ?? 0} approved · {d.counts.posted ?? 0} posted{mix ? ` · ${mix}` : ''}</p>
          {d.months.length > 1 ? <ul className="mt-3 flex flex-wrap gap-2 text-sm">{d.months.map((m) => <li key={m}><Link className="inline-flex min-h-11 items-center underline" href={`/staff/social?month=${m}`} aria-current={m === d.month ? 'page' : undefined}>{monthName(m)}</Link></li>)}</ul> : null}
          {drafts.length > 1 ? <div className="mt-3"><ActionForm action={decideSocialPost} label={`Approve all ${drafts.length} drafts`} hidden={{ id: drafts[0]!.id, do: 'approve_all' }} /></div> : null}
        </Card>
        <Card title={`Posts (${d.rows.length})`}>
          {d.rows.length === 0 ? <Empty>No plan for this month yet. The next plan is written on the plan day, and you get an alert and a To-do when it is ready.</Empty> : <ul className="divide-y divide-slate-100" data-testid="social-posts">{d.rows.map((r) => (
            <li key={r.id} className="space-y-3 py-4 text-sm">
              <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{dayName(r.day)} at {r.time}</span><span>{CHANNEL[r.channel] ?? r.channel} · {FORMAT[r.format] ?? r.format} · {r.pillar}</span><Pill value={STATE[r.status] ?? r.status} />{r.by ? <span className="text-slate-700">by {r.by}</span> : null}</p>
              {r.status === 'posted' ? <p className="whitespace-pre-line break-words">{r.caption}</p> : (
                <ActionForm action={decideSocialPost} label="Save the edit" tone="quiet" hidden={{ id: r.id, do: 'save' }}>
                  <label className="w-full text-sm font-semibold">Caption<textarea name="caption" defaultValue={r.caption} rows={4} minLength={10} maxLength={2200} className="mt-1 block w-full rounded-md border border-slate-300 p-2" /></label>
                </ActionForm>)}
              {r.path ? <p className="break-all text-slate-700">Link in the post: <span className="font-mono">{env.siteOrigin}{r.path}</span></p> : null}
              {r.posted_url ? <a className="inline-flex min-h-11 items-center text-teal-800 underline" href={r.posted_url} target="_blank" rel="noopener noreferrer">See the {CHANNEL[r.channel] ?? r.channel} post</a> : null}
              <div className="flex flex-wrap gap-3">
                {r.status === 'draft' || r.status === 'rejected' ? <ActionForm action={decideSocialPost} label="Approve" hidden={{ id: r.id, do: 'approve' }} /> : null}
                {r.status === 'draft' || r.status === 'rejected' ? <ActionForm action={decideSocialPost} label="Write it again" tone="quiet" hidden={{ id: r.id, do: 'regenerate' }} /> : null}
                {r.status === 'draft' || r.status === 'approved' ? <ActionForm action={decideSocialPost} label="Do not use" tone="quiet" hidden={{ id: r.id, do: 'reject' }} /> : null}
              </div>
              {r.status === 'approved' ? <ActionForm action={decideSocialPost} label="Mark as posted" hidden={{ id: r.id, do: 'posted' }}><label className="text-sm font-semibold">Link to the post (optional)<input name="url" type="url" inputMode="url" placeholder="https://" maxLength={300} className={`${input} w-72 max-w-full`} /></label></ActionForm> : null}
            </li>))}</ul>}
        </Card>
      </div>
    </>
  );
}
