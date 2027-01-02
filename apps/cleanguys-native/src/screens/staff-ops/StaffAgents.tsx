import { Badge, H2, P } from '@almash/kit/native-app/ui';
import type { Copy } from '../../api/staff-ops';
import { Page, Section, when } from '../staff/parts';
import { OpsForm, useOps } from './parts';

// The site's /staff/agents and /admin/agents, natively (REQ-050): where each agent stands, a form to ask one, and what was asked and
// done. The server sends the words; an Admin also sees what waits and switches agents. Extra instructions are written on the site.
interface Role { role: string; label: string; title?: string; looks_after?: string | null; enabled: boolean; preview_only: boolean; waiting: number | null; done_7d: number; handed_back_7d: number; failed_7d: number; state: string; can_switch: boolean }
interface Item { id: string; number: string; role: string; who?: string; title: string; status: string; status_word: string; source_word: string; outcome: string | null; created_at: string; finished_at: string | null; asked_by: string | null }
interface Change { id: string; meta: string; what: string; label: string | null; lines: string[]; undo: boolean; end: string | null }
interface Known { names: string; rows: Array<{ id: string; ask: string; says: string; acts: Array<[action: string, label: string]> }> }
interface Data { asks?: Array<readonly [string, string]>; known?: Known | null; admin: boolean; roles: Role[]; items: Item[]; changes?: Change[] }

export function StaffAgents() {
  const r = useOps<Data, Copy>('agents', {}, 30); const d = r.data; const c = r.copy;
  const on = d?.asks ?? d?.roles.filter((x) => x.enabled).map((x) => [x.role, x.label] as const) ?? []; const label = (role: string) => d?.roles.find((x) => x.role === role)?.label ?? role;
  const reload = () => { r.reload(); };
  return (
    <Page title={c.title ?? 'Agents'} sub={c.sub} {...r}>
      {d ? <>
        {on.length ? (
          <Section title={c.ask ?? 'Ask an agent'}>
            <OpsForm name="agentDesk" label="Ask" hidden={{ action: 'ask' }} onDone={reload} fields={[
              { k: 'role', label: 'Agent', type: 'select', options: on },
              { k: 'title', label: 'What should it do', need: 'what it should do', max: 200 }, { k: 'detail', label: 'Details (optional)', type: 'area', max: 4000 }]} />
          </Section>) : <P quiet>{c.off ?? ''}</P>}
        {d.roles.map((x, i) => (
          <Section key={x.role} title={x.title ?? x.label} i={i}>
            <Badge kind={x.enabled ? 'ok' : 'accent'}>{x.state}</Badge>
            <P>{`Last 7 days: ${x.done_7d} done, ${x.handed_back_7d} given to a person, ${x.failed_7d} failed.${x.waiting !== null ? ` Waiting now: ${x.waiting}.` : ''}`}</P>
            {x.looks_after ? <P quiet>{`Looks after: ${x.looks_after}.`}</P> : null}
            {x.preview_only ? <P quiet>It prepares changes and never makes them.</P> : null}
            {x.can_switch ? <OpsForm name="agentDesk" label={x.enabled ? 'Switch off' : 'Switch on'} kind="quiet" hidden={{ action: 'switch', role: x.role, on: !x.enabled }} onDone={reload} /> : null}
          </Section>))}
        {d.known ? <WeTell k={d.known} reload={reload} /> : null}
        <H2>{c.asked ?? ''}</H2>
        {d.items.length ? d.items.map((i) => (
          <Section key={i.id} title={i.title}>
            <P quiet>{`${i.number}, ${i.who ?? label(i.role)}, ${i.source_word}${i.asked_by ? ` (${i.asked_by})` : ''}, ${when(i.finished_at ?? i.created_at)}`}</P>
            <P>{i.outcome ? `${i.status_word}. ${i.outcome}` : i.status_word}</P>
            {i.status === 'queued' || i.status === 'running' ? <OpsForm name="agentDesk" label="Cancel" kind="quiet" hidden={{ action: 'cancel', id: i.id }} onDone={reload} /> : null}
            {d.admin && (i.status === 'failed' || i.status === 'handed_back') ? <OpsForm name="agentDesk" label="Run again" kind="quiet" hidden={{ action: 'retry', id: i.id }} onDone={reload} /> : null}
          </Section>)) : <P quiet>{c.empty ?? ''}</P>}
        {d.admin && d.changes ? <H2>What the agents changed</H2> : null}
        {d.admin && d.changes?.length === 0 ? <P quiet>No changes yet.</P> : null}
        {d.changes?.map((x) => (
          <Section key={x.id} title={x.label ? `${x.what}: ${x.label}` : x.what}>
            <P quiet>{x.meta}</P>
            {x.lines.map((l) => <P key={l}>{l}</P>)}
            {x.end ? <P quiet>{x.end}</P> : null}
            {x.undo ? <OpsForm name="agentDesk" label="Undo" kind="quiet" hidden={{ action: 'undo', id: x.id }} onDone={reload} /> : null}
          </Section>))}
      </> : null}
    </Page>
  );
}

/** What we tell customers: one list for the agents, and for the website after an Admin's Yes. */
function WeTell({ k, reload }: { k: Known; reload: () => void }) {
  return <>
    <H2>What we tell customers</H2>
    {k.rows.length ? k.rows.map((x) => (
      <Section key={x.id} title={x.ask}>
        <P>{x.says}</P>
        {x.acts.map(([action, name]) => <OpsForm key={action} name="agentDesk" label={name} kind="quiet" hidden={{ action, id: x.id }} onDone={reload} />)}
      </Section>)) : <P quiet>Nothing yet. Add the first answer below.</P>}
    <Section title="Add an answer">
      {k.names ? <P quiet>{`For a price or a limit write its name: ${k.names}.`}</P> : null}
      <OpsForm name="agentDesk" label="Add" hidden={{ action: 'know_add' }} onDone={reload} fields={[
        { k: 'topic', label: 'Topic', need: 'a topic', max: 40 }, { k: 'ask', label: 'What a customer asks', need: 'the question', max: 200 }, { k: 'answer', label: 'What we answer', type: 'area', need: 'the answer', max: 500 },
        { k: 'website', label: 'The website may say it too', type: 'switch' }]} />
    </Section>
  </>;
}
