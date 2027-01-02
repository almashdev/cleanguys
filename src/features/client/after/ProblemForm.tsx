'use client';
import { field, labelCls } from '@/features/client/fields';
import { SaveWithPhotos } from '@/features/uploads/parts';

export function ProblemForm({ jobId, max, running = false }: { jobId: string; max: number; running?: boolean }) {
  return (
    <SaveWithPhotos side="client" save="problem" place="problem-photo" target={jobId} fields={{ job_id: jobId }} href={`/account/jobs/${jobId}`} title="Your report" label="Send the report" testId="problem-form"
      picker={{ label: `Photos (optional, up to ${max})`, max, testId: 'problem-photos' }}>
      <label className={labelCls}>What is it about?<select name="kind" required defaultValue="" className={field}><option value="" disabled>Choose one</option><option value="missed">Something was missed</option><option value="quality">Not clean enough</option><option value="damage">Something is damaged</option>{running ? <option value="safety">Something is not safe</option> : null}<option value="other">Something else</option></select></label>
      <label className={labelCls}>What is wrong, and where?<textarea name="body" required minLength={10} maxLength={2000} rows={4} className={`${field} py-2`} /></label>
    </SaveWithPhotos>
  );
}
