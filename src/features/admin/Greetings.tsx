'use client';
import { startTransition, useActionState } from 'react';
import { GreetingsAdmin } from '@almash/kit/greetings';
import type { GreetingList } from '@almash/kit/greetings/model';
import { Said } from '@almash/kit/ui/said';
import { saveGreeting } from '@/server/actions/staff';

const shown = async () => {};
/** The kit's list of holidays (0170). Sent by hand, as ActionForm does, so a refusal says why and what was typed stays. */
export function Greetings({ data }: { data: GreetingList & { ready: boolean } }) {
  const [state, run] = useActionState(saveGreeting, { ok: true, message: '' });
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.target as HTMLFormElement); startTransition(() => run(f)); }}>
      {!data.ready ? <p role="note" className="mb-4 rounded-md bg-amber-50 p-3 text-sm">In Settings, fill the mailing address and switch on <strong>Send offer emails</strong> first. No greeting leaves without both.</p> : null}
      <GreetingsAdmin data={data} save={shown} codes points={false} />
      {state.ok ? <Said text={state.message} at={state} /> : <p role="alert" className="sticky bottom-20 mt-3 sm:bottom-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{state.message}</p>}
    </div>
  );
}
