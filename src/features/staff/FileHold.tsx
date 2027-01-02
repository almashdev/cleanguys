import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, when } from '@/features/staff/ui';
import { holdFiles } from '@/server/actions/staff';

export interface Hold { id: string; reason: string; by: string | null; at: string }
/** A legal hold on the files of a job (0273): staff put it on, an Admin ends it on Files kept. */
export function FileHold({ job, hold, admin }: { job: string; hold: Hold | null; admin: boolean }) {
  return (
    <Card title="Keep the files">
      {hold ? <p className="text-sm" data-testid="file-hold"><span className="font-semibold">On hold: nothing of this job is deleted.</span> {hold.reason} · {hold.by ?? 'Staff'} · {when(hold.at)}. {admin ? <Link href="/admin/files" className="font-semibold underline">End it on Files kept</Link> : 'An Admin can end it.'}</p> : (
        <details><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold underline">Put a hold on the files</summary>
          <p className="mb-2 text-sm text-slate-700">For a lawyer, an insurer or a case you expect. Photos and documents of this job then stay past their keep time.</p>
          <ActionForm action={holdFiles} label="Put the hold on" tone="quiet" hidden={{ job_id: job }}>
            <label className="text-sm font-semibold">Why<input name="reason" required minLength={5} maxLength={300} className="mt-1 block min-h-11 w-64 max-w-full rounded-md border border-slate-300 bg-white px-2 font-normal" /></label>
          </ActionForm></details>)}
    </Card>
  );
}
