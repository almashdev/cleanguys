import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { Card, when } from '@/features/staff/ui';
import { longDay } from '@/lib/money';
import { answerDate } from '@/server/actions/client';

export interface DateAsk { id: string; new_date: string; note: string | null; ends_at: string }
/** A new date Dispatch asked for (0209): yes or no. The booked day stays until the client says yes. */
export function DateProposal({ job, booked, ask }: { job: string; booked: string | null; ask: DateAsk }) {
  return (
    <Card title={`Can we come on ${longDay(ask.new_date)}?`}>
      <div data-testid="date-proposal" className="space-y-4 text-sm text-slate-900">
        <p>{booked ? `Your visit is booked for ${longDay(booked)}. That day stays until you say yes.` : 'Nothing is set until you say yes.'} Please answer by {when(ask.ends_at).replace(/\.$/, '')}.</p>
        {ask.note ? <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3">{ask.note}</p> : null}
        <ClientForm action={answerDate} label="Yes, that day works" hidden={{ job_id: job, id: ask.id, accept: '1' }} />
        <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-800 underline">That day does not work</summary>
          <div className="mt-2"><ClientForm action={answerDate} label="No, find another day" tone="quiet" hidden={{ job_id: job, id: ask.id, accept: '' }}>
            <label className={labelCls}>Which days suit you? (optional)<textarea name="note" rows={2} maxLength={500} className={field} /></label>
          </ClientForm></div></details>
      </div>
    </Card>
  );
}
