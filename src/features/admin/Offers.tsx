import Link from 'next/link';
import { Card, Empty, Pill } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { longDay } from '@/lib/money';
import { dateTo } from '@/lib/clock';

export interface Referral { id: string; client: string; request: string | null; lead_id: string | null; job_id: string | null; job_number: string | null; status: string; reason: string | null; reward_code: string | null; created_at: string }
export interface Season { on: boolean; ready: boolean; sent_year: number; services: Array<{ slug: string; name: string; months: number[]; on_day: string | null; count: number; who: Array<{ name: string; email: string; last_on: string }> }> }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const settings = <Link href="/admin/settings" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Settings</Link>;

/** Friends sent by clients: who sent them, what came of it, and why one did not count. */
export function ReferralsCard({ rows }: { rows: Referral[] }) {
  return (
    <Card title="Friends sent by clients" action={settings}>
      {rows.length ? <Listed id="friends-sent" filters={['Status']} by={rows.map((r) => ({ Client: r.client, Sent: dateTo(r.created_at), Status: r.status }))}><ul className="divide-y divide-slate-100 text-sm">{rows.map((r) => <li key={r.id} className="py-2">{dateTo(r.created_at)} · {r.client} sent {r.lead_id ? <Link className="underline" href={`/staff/leads/${r.lead_id}`}>{r.request}</Link> : 'a friend'}{r.job_id ? <> · job <Link className="underline" href={`/staff/jobs/${r.job_id}`}>{r.job_number}</Link></> : null} · <Pill value={r.status} />{r.reward_code ? ` · ${r.reward_code}` : ''}{r.reason ? ` · ${r.reason}` : ''}</li>)}</ul></Listed>
        : <Empty>No client has sent a friend yet. Each client&apos;s link is on their account.</Empty>}
    </Card>
  );
}

/** Who would get a seasonal reminder, before anything is turned on. */
export function SeasonCard({ s }: { s: Season }) {
  return (
    <Card title="Seasonal reminders" action={settings}>
      <p className="text-sm">{s.on ? 'On: they go out by themselves at 10 in the morning.' : 'Off: nothing is sent. This is who would get one.'} {s.sent_year} sent this year.</p>
      {!s.ready ? <p role="note" className="mt-2 rounded-md bg-amber-50 p-3 text-sm">In Settings, fill the mailing address and switch on <strong>Send offer emails</strong> first. No reminder leaves without both.</p> : null}
      <ul className="mt-3 divide-y divide-slate-100 text-sm" data-testid="season">{s.services.map((x) => <li key={x.slug} className="py-2">
        {x.count ? <details><summary className="min-h-11 cursor-pointer content-center"><span className="font-semibold">{x.name}</span> · {x.months.map((m) => MONTHS[m - 1]).join(' and ')} · {x.count} client{x.count === 1 ? '' : 's'} on {longDay(x.on_day!)}</summary>
          <ul className="space-y-1 pb-2 pl-4">{x.who.slice(0, 50).map((w) => <li key={w.email} className="break-words">{w.name || 'No name'}, {w.email}, last job {longDay(w.last_on)}</li>)}{x.count > 50 ? <li>and {x.count - 50} more</li> : null}</ul></details>
          : <p className="min-h-11 content-center"><span className="font-semibold">{x.name}</span> · {x.months.length ? `${x.months.map((m) => MONTHS[m - 1]).join(' and ')} · nobody yet` : 'never'}</p>}</li>)}</ul>
    </Card>
  );
}
