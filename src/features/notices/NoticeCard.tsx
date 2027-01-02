import { ClientForm } from '@/features/client/ClientForm';
import { Card, Empty } from '@/features/staff/ui';
import type { ClientState } from '@/server/actions/client';
import { waysOf, type NoticeChoice, type NoticeCopy } from './choices';

/** One card for a client and a crew company: every kind with the channels it can come by, and one Save. */
export function NoticeCard({ choices, copy, action }: { choices: NoticeChoice[]; copy: NoticeCopy; action: (s: ClientState, f: FormData) => Promise<ClientState> }) {
  const toggle = (name: string, label: string, kind: string, on: boolean) => <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name={`${name}_${kind}`} defaultChecked={on} role="switch" className="switch" />{label}</label>;
  return (
    <div id="notices" className="scroll-mt-24">
      <Card title={copy.title}>
        <p className="mb-4 text-sm text-slate-700">{copy.intro}</p>
        {choices.length ? (
          <ClientForm action={action} label={copy.save} testId="notice-choices">
            <ul className="divide-y divide-slate-200">{choices.map((c) => (
              <li key={c.kind} className="py-4 first:pt-0">
                <fieldset><legend className="text-sm font-semibold">{c.label}</legend>
                  <p className="mt-1 text-sm text-slate-700">{c.about}</p>
                  <input type="hidden" name="kind" value={`${c.kind}:${c.email ? 'e' : ''}${c.text === null ? '' : 't'}${c.push === null ? '' : 'p'}`} />
                  <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-2">
                    {c.email ? <label className="w-full text-sm sm:w-56">{copy.email}<select name={`email_${c.kind}`} defaultValue={c.email} className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2">{waysOf(c, copy).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                      : <p className="text-sm text-slate-700 sm:w-56">{copy.always}</p>}
                    {c.text === null ? null : toggle('text', copy.text, c.kind, c.text)}
                    {c.push === null ? null : toggle('push', copy.push, c.kind, c.push)}
                  </div></fieldset>
              </li>))}</ul>
            {copy.textsOff && choices.every((c) => c.text === null) ? <p className="text-sm text-slate-700">{copy.textsOff}</p> : null}
          </ClientForm>) : <Empty>There is nothing to choose right now.</Empty>}
      </Card>
    </div>
  );
}
