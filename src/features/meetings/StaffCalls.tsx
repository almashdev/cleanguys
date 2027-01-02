import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, when } from '@/features/staff/ui';
import { callDo, saveCallHours } from '@/server/actions/staff';
import { phoneDisplay } from '@/server/facts';
import { STATUS_OF, TAKES, takesFor, WEEK_DAYS, type CallPerson, type CallsOf, type CallsWeek } from './model';
import { TimePick } from './TimePick';

const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';
const more = 'inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-800 underline';

/** The booked call on the page of a lead or a company: the next one with its buttons, or the link to send. */
export function CallCard({ m, hidden, back, first }: { m: CallsOf; hidden: { lead_id: string } | { fleet_id: string }; back: string; first: string }) {
  const c = m.call, h = { ...hidden, back };
  if (!c && !m.open && !m.past.length) return null;   // nobody takes calls yet: an Admin sets the hours on Schedule
  return (
    <Card title="Booked call">
      {c ? <div className="space-y-3 text-sm" data-testid="staff-call">
        <p><span className="font-semibold">{c.when}</span>, {c.minutes} minutes · {c.staff ?? 'nobody yet'} · <a className="underline" href={`tel:${c.phone}`}>{phoneDisplay(c.phone)}</a></p>
        {c.topic ? <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3">{c.topic}</p> : null}
        {c.past ? <div className="flex flex-wrap gap-2"><ActionForm action={callDo} label="We talked" hidden={{ ...h, id: c.id, do: 'done' }} /><ActionForm action={callDo} label="No answer" tone="quiet" hidden={{ ...h, id: c.id, do: 'missed' }} /></div> : <>
          {c.days?.length ? <details><summary className={more}>Move the call</summary><div className="mt-2"><ActionForm action={callDo} label="Move it and tell them" hidden={{ ...h, id: c.id, do: 'move' }}><TimePick days={c.days} now={c.at} /></ActionForm></div></details> : null}
        </>}
        <details><summary className={more}>Cancel the call</summary><div className="mt-2"><ActionForm action={callDo} label="Cancel it and tell them" tone="quiet" hidden={{ ...h, id: c.id, do: 'cancel' }}>
          <label className="w-full text-sm font-semibold">Reason (they read it)<input name="reason" required minLength={3} maxLength={300} className={`${input} w-full`} /></label></ActionForm></div></details>
      </div> : m.open ? <div className="space-y-2 text-sm"><p>Send {first || 'them'} the link to choose a time. {'lead_id' in hidden ? 'The lead' : 'Dispatch'} gets the call as a To do.</p><ActionForm action={callDo} label="Email the link to book a call" tone="quiet" hidden={{ ...h, do: 'invite' }} /></div> : null}
      {m.past.length ? <ul className="mt-3 space-y-1 text-sm">{m.past.map((p) => <li key={p.id}>{p.when} · {STATUS_OF[p.status]}{p.staff ? ` · ${p.staff}` : ''}</li>)}</ul> : null}
    </Card>
  );
}

/** The calls of the week on the schedule, and for an Admin the hours they can be booked in. */
export function CallsOnSchedule({ w, people }: { w: CallsWeek; people: CallPerson[] | null }) {
  return (
    <Card title={`Booked calls (${w.calls.filter((c) => c.status === 'booked').length})`}>
      {w.calls.length ? <ul className="divide-y divide-slate-100 text-sm" data-testid="booked-calls">{w.calls.map((c) => (
        <li key={c.id} className="py-2"><Link href={c.page} className="font-semibold underline">{c.who ?? 'No name'}</Link> · {when(c.at)} · {c.minutes} minutes · {c.mine ? 'you' : c.staff ?? 'nobody yet'} · {c.kind === 'lead' ? 'client' : 'company'}{c.status === 'booked' ? '' : ` · ${STATUS_OF[c.status]}`}</li>))}</ul>
        : <Empty>{w.set ? 'No call is booked this week.' : people ? 'Nobody takes booked calls yet. Set the hours of a person below: from then on clients and companies get the link to book.' : 'Nobody takes booked calls yet. An Admin sets the hours here.'}</Empty>}
      {people ? <details className="mt-3"><summary className={more}>Call hours</summary>
        <p className="mt-2 text-sm text-slate-700">The times somebody can be booked for a call, in Toronto time. Empty days take no calls. Length, notice and reminder are in <Link href="/admin/settings" className="underline">Settings</Link>, Scheduling.</p>
        <div className="mt-3 space-y-2" data-testid="call-hours">{people.map((p) => <PersonHours key={p.id} p={p} />)}</div></details> : null}
    </Card>
  );
}
function PersonHours({ p }: { p: CallPerson }) {
  const n = Object.keys(p.hours).length, takes = takesFor(p.role);
  return (
    <details className="rounded-lg border border-slate-200 p-3"><summary className="min-h-11 cursor-pointer content-center text-sm"><span className="font-semibold">{p.name}</span> · {n ? `${n} ${n === 1 ? 'day' : 'days'} a week, ${TAKES[p.takes].toLowerCase()}` : 'takes no calls'}</summary>
      <div className="mt-3"><ActionForm key={JSON.stringify([p.takes, p.hours, p.off])} action={saveCallHours} label={`Save the hours of ${p.name.split(' ')[0]}`} hidden={{ staff_id: p.id }}>
        <label className="text-sm font-semibold">Who can book<select name="takes" defaultValue={takes.includes(p.takes) ? p.takes : takes[0]} className={input}>{takes.map((t) => <option key={t} value={t}>{TAKES[t]}</option>)}</select></label>
        <div className="grid w-full gap-2 sm:grid-cols-2 xl:grid-cols-3">{WEEK_DAYS.map(([d, name]) => (
          <fieldset key={d} className="rounded-md bg-slate-50 p-2"><legend className="text-sm font-semibold">{name}</legend><span className="flex flex-wrap items-center gap-2 text-sm">
            <input type="time" step={300} name={`from_${d}`} defaultValue={p.hours[d]?.[0] ?? ''} aria-label={`${name} from`} className={input} /> to <input type="time" step={300} name={`to_${d}`} defaultValue={p.hours[d]?.[1] ?? ''} aria-label={`${name} to`} className={input} /></span></fieldset>))}</div>
        {p.off.length ? <fieldset className="w-full text-sm"><legend className="font-semibold">Days off (untick to take calls again)</legend><span className="flex flex-wrap gap-x-4">{p.off.map((o) => <label key={o} className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name="off" value={o} defaultChecked className="h-5 w-5" />{o}</label>)}</span></fieldset> : null}
        <label className="text-sm font-semibold">Add days off from<input type="date" name="off_from" className={input} /></label><label className="text-sm font-semibold">to<input type="date" name="off_to" className={input} /></label>
      </ActionForm></div></details>
  );
}
