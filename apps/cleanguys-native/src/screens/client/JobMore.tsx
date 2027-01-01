import { useState } from 'react';
import { Button, Card, Field, H2, Note, P } from '@almash/kit/native-app/ui';
import { PROBLEM_KINDS, dateTo, longDay, type JobMore as More } from '../../api/client';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { uploads, useArrived } from '../../uploads';
import { Choice, Msg, cl, useAct } from './parts';
import { slot } from '../../ui/month';

function Problem({ m, reload }: { m: More; reload: () => Promise<void> }) {
  const act = useAct(); const [open, setOpen] = useState(false); const [kind, setKind] = useState(''); const [body, setBody] = useState('');
  const group = `problem:${m.id}`; useArrived(group, reload);
  const send = () => {
    if (!kind) return act.say('Choose what it is about.');
    if (body.trim().length < 10) return act.say('Tell us what is wrong, and where.');
    if (uploads.group(group).some((j) => j.state === 'refused')) return act.say('One photo was not sent. Press Retry or Remove on it first.');
    const what = { kind, body: body.trim() };
    // photos still on their way: the report goes by itself after them, and the client goes on
    if (uploads.unsent(group)) return act.run(async () => (uploads.finishWhenSent({ group, kind: 'problem', args: { role: 'client', id: m.id, ...what }, label: 'Your report', href: `/account/jobs/${m.id}` })
      ? { ok: true as const, data: { message: 'Sends by itself when your photos arrive. You can carry on.' } } : { ok: false as const, code: 'auth' as const, error: uploads.words.signIn }));
    return act.run(() => cl.jobProblem(m.id, { ...what, uploads: uploads.results(group).map((r) => String(r.upload)) }), () => { uploads.clear(group); return reload(); });
  };
  return (
    <Card>
      <Button kind="quiet" title={m.running ? 'Something wrong right now?' : 'Report a problem'} onPress={() => setOpen(!open)} />
      {open ? <>
        <P>{m.running ? 'Tell us here. Dispatch sees it at once. If anyone is hurt or in danger, call 911 first.' : `Tell us by ${longDay(m.report_until)} and we make it right.`}</P>
        <Choice label="What is it about?" value={kind} options={m.running ? PROBLEM_KINDS : PROBLEM_KINDS.filter((k) => k.value !== 'safety')} onChange={setKind} />
        <Field label="What is wrong, and where?" value={body} onChangeText={setBody} multiline maxLength={2000} />
        <MultiPhoto box={uploads} group={group} sender="problem" args={{ role: 'client', id: m.id }} max={m.photos_max} label={`Photos (optional, up to ${m.photos_max})`} />
        <Msg m={act.msg} />
        <Button title="Send the report" busy={act.busy} onPress={send} />
      </> : null}
    </Card>
  );
}
/** After a job: book it again in one tap, report a problem, and see our answer or the day we come back. */
export function JobMore({ m, reload }: { m: More; reload: () => Promise<void> }) {
  const again = useAct();
  return (
    <>
      {m.redo_of ? <Note kind="ok">{`This visit makes job ${m.redo_of} right. There is nothing to pay.`}</Note> : null}
      {m.can_again ? <Card><H2>Book it again</H2><P>{`The same ${m.service.toLowerCase()} at the same address. We email you a new quote first.`}</P><Msg m={again.msg} /><Button title="Book again" busy={again.busy} onPress={() => again.run(() => cl.jobAgain(m.id))} /></Card> : null}
      {m.problems.map((p) => (
        <Card key={p.id}>
          <H2>{`Your report: ${p.status === 'closed' ? 'answered' : p.visit ? 'we are coming back' : 'we are looking at it'}`}</H2>
          <P quiet>{[PROBLEM_KINDS.find((k) => k.value === p.kind)?.label ?? p.kind, dateTo(p.created_at), p.photos ? `${p.photos} photo${p.photos === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}</P>
          <P>{p.body}</P>
          {p.visit?.date ? <P>{`${p.status === 'closed' ? 'We came back on' : 'We come back on'} ${longDay(p.visit.date)}${p.visit.start ? `, ${slot(p.visit.start, p.visit.end)}` : '.'} There is nothing to pay.`}</P> : null}
          {p.answer ? <P>{`Our answer: ${p.answer}`}</P> : p.visit ? null : <P quiet>{m.running ? 'Our dispatch team has it now. If it cannot wait, call us.' : 'We answer by email within one business day.'}</P>}
        </Card>
      ))}
      {m.report_until ? <Problem m={m} reload={reload} /> : null}
    </>
  );
}
