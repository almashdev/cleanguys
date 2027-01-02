import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, when } from '@/features/staff/ui';
import { fixStep } from '@/server/actions/staff';
import { STEP_WORDS, stepChoices, type Step } from './steps';

const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2 font-normal';
/** The crew's steps with their times, and for Dispatch the form that puts one right (0272). Nobody is told unless the box is ticked. */
export function StepFix({ job, canFix }: { job: { id: string; status: string; steps: Step[] }; canFix: boolean }) {
  const open = !['invoiced', 'paid', 'cancelled'].includes(job.status);
  return (
    <div id="steps" className="scroll-mt-24">
      <Card title="Steps of the day">
        {job.steps.length ? <ul className="mb-3 space-y-1 text-sm" data-testid="job-steps">{job.steps.map((s) => <li key={s.step}><span className="font-semibold">{STEP_WORDS[s.step]}</span> · {when(s.at)}{s.by ? <span className="block text-slate-700">Put right by {s.by}: {s.reason}</span> : null}</li>)}</ul> : <div className="mb-3"><Empty>The crew has not started yet.</Empty></div>}
        {canFix && open ? (
          <details><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold underline">Put a step right</summary>
            <div className="mt-2"><ActionForm action={fixStep} label="Save the step" hidden={{ job_id: job.id }}>
              <label className="text-sm font-semibold">What to change<select name="to" required defaultValue="" className={input}><option value="" disabled>Choose</option>{stepChoices(job.status, job.steps).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="text-sm font-semibold">When it happened (empty: now)<input type="datetime-local" name="at" className={input} /></label>
              <label className="text-sm font-semibold">Why<input name="reason" required minLength={5} maxLength={300} className={`${input} w-64 max-w-full`} /></label>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="tell" className="h-5 w-5" />Tell the crew, and the client when it is news</label>
            </ActionForm></div>
            <p className="mt-2 text-xs text-slate-700">Nobody is told unless you tick it. Taking back done also takes back a crew payout that nobody approved yet; once it is approved, the job stays done. The change and the reason stay in the log.</p>
          </details>) : null}
      </Card>
    </div>
  );
}
