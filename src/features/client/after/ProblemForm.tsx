'use client';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { reportProblem } from '@/server/actions/client-more';
import type { ClientState } from '@/server/actions/client';

const MAX_TOGETHER = 15 * 1024 * 1024;
/** Too large to arrive: said here, before the upload starts. */
async function send(s: ClientState, f: FormData): Promise<ClientState> {
  const size = f.getAll('photos').reduce((n, x) => n + (typeof x === 'object' ? x.size : 0), 0);
  if (size > MAX_TOGETHER) return { ok: false, message: 'These photos are too large together. Choose fewer, up to 15 MB in all.' };
  try { return await reportProblem(s, f); } catch { return { ok: false, message: 'Nothing was sent. Check your connection and try again, or call us.' }; }
}
export function ProblemForm({ jobId, max }: { jobId: string; max: number }) {
  return (
    <ClientForm action={send} label="Send the report" hidden={{ job_id: jobId }} testId="problem-form">
      <label className={labelCls}>What is it about?<select name="kind" required defaultValue="" className={field}><option value="" disabled>Choose one</option><option value="missed">Something was missed</option><option value="quality">Not clean enough</option><option value="damage">Something is damaged</option><option value="other">Something else</option></select></label>
      <label className={labelCls}>What is wrong, and where?<textarea name="body" required minLength={10} maxLength={2000} rows={4} className={`${field} py-2`} /></label>
      <label className={labelCls}>Photos (optional, up to {max})<input type="file" name="photos" accept="image/jpeg,image/png" multiple className="mt-1 block min-h-12 w-full py-2 text-sm font-normal" /></label>
    </ClientForm>
  );
}
