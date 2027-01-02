import { ClientForm } from '@/features/client/ClientForm';
import { ProblemForm } from '@/features/client/after/ProblemForm';
import { card } from '@/features/client/labels';
import { dateTo, slot } from '@/lib/clock';
import { server } from '@/lib/db';
import { longDay } from '@/lib/money';
import { bookAgain } from '@/server/actions/client-more';

interface More { id: string; service: string; can_again: boolean; redo_of: string | null; report_until: string | null; running?: boolean; photos_max: number;
  problems: Array<{ id: string; kind: string; body: string; photos: number; status: 'open' | 'closed'; answer: string | null; created_at: string; closed_at: string | null; visit: { id: string; date: string | null; start: string | null; end: string | null; status: string } | null }> }
const KIND: Record<string, string> = { missed: 'Something was missed', quality: 'Not clean enough', damage: 'Something is damaged', safety: 'Something is not safe', other: 'Something else' };

/** After a job: book it again in one tap, report a problem (also while the crew is at work), and see our answer or the day we come back. */
export async function JobMore({ email, jobId }: { email: string; jobId: string }) {
  const m = await server<More | null>('client_job_more', { email, job_id: jobId }).catch(() => null);
  if (!m) return null;
  return (
    <>
      {m.redo_of ? <p role="note" className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-950">This visit makes job {m.redo_of} right. There is nothing to pay.</p> : null}
      {m.can_again ? (
        <section className={card} aria-labelledby="again"><h2 id="again" className="mb-3 text-base font-bold text-slate-900">Book it again</h2>
          <p className="mb-3 text-sm">The same {m.service.toLowerCase()} at the same address. We email you a new quote first.</p>
          <ClientForm action={bookAgain} label="Book again" hidden={{ job_id: m.id }} testId="book-again" /></section>
      ) : null}
      {m.problems.map((p) => (
        <section key={p.id} className={`${card} space-y-2 text-sm`} data-testid="problem">
          <h2 className="text-base font-bold text-slate-900">Your report: {p.status === 'closed' ? 'answered' : p.visit ? 'we are coming back' : 'we are looking at it'}</h2>
          <p className="text-muted-foreground">{KIND[p.kind] ?? p.kind} · {dateTo(p.created_at)}{p.photos ? ` · ${p.photos} photo${p.photos === 1 ? '' : 's'}` : ''}</p>
          <p className="whitespace-pre-wrap break-words">{p.body}</p>
          {p.visit?.date ? <p className="font-semibold">{p.status === 'closed' ? 'We came back on' : 'We come back on'} {longDay(p.visit.date)}{p.visit.start ? `, ${slot(p.visit.start, p.visit.end)}` : '.'} There is nothing to pay.</p> : null}
          {p.answer ? <p><span className="font-semibold">Our answer:</span> {p.answer}</p> : p.visit ? null : <p>{m.running ? 'Our dispatch team has it now. If it cannot wait, call us.' : 'We answer by email within one business day.'}</p>}
        </section>
      ))}
      {m.report_until ? (
        <details className={card} data-testid="report-problem"><summary className="min-h-11 cursor-pointer content-center font-semibold">{m.running ? 'Something wrong right now?' : 'Report a problem'}</summary>
          <p className="my-3 text-sm">{m.running ? 'Tell us here. Dispatch sees it at once. If anyone is hurt or in danger, call 911 first.' : `Tell us by ${longDay(m.report_until)} and we make it right.`}</p>
          <ProblemForm jobId={m.id} max={m.photos_max} running={m.running === true} /></details>
      ) : null}
    </>
  );
}
