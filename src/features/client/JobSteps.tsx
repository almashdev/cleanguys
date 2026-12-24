import { JOB_STATUS, JOB_STEPS } from './labels';

/** Where a visit is: a bar with one part a step, the step's name in words, and every name from a tablet up. */
export function JobSteps({ status }: { status: string }) {
  const at = JOB_STEPS.indexOf((status === 'assigned' ? 'scheduled' : status === 'invoiced' ? 'completed' : status) as (typeof JOB_STEPS)[number]);
  if (status === 'cancelled' || at < 0) return null;
  const word = (s: string) => (s === 'quote_accepted' ? 'Booked' : JOB_STATUS[s] ?? s);
  return (
    <div data-testid="job-steps">
      <p className="mb-2 text-sm text-slate-900 sm:sr-only">Step {at + 1} of {JOB_STEPS.length}: <span className="font-semibold">{word(JOB_STEPS[at]!)}</span></p>
      <ol className="flex gap-1.5" aria-label="Progress">{JOB_STEPS.map((s, i) => (
        <li key={s} className="flex-1" aria-current={i === at ? 'step' : undefined}>
          <span className={`block h-1.5 rounded-full ${i <= at ? 'bg-primary' : 'bg-slate-200'}`} />
          <span className={`mt-1.5 text-xs max-sm:sr-only sm:block ${i === at ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{word(s)}<span className="sr-only">{i <= at ? ', done' : ''}</span></span>
        </li>))}</ol>
    </div>
  );
}
