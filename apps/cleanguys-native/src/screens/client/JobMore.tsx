import { useState } from 'react';
import { Button, Card, Field, H2, Note, P } from '@almash/kit/native-app/ui';
import { PROBLEM_KINDS, dateTo, longDay, type JobMore as More } from '../../api/client';
import { PhotoPicker } from '../quote/work';
import { Choice, Msg, cl, useAct } from './parts';

function Problem({ m, reload }: { m: More; reload: () => Promise<void> }) {
  const act = useAct(); const [open, setOpen] = useState(false); const [kind, setKind] = useState(''); const [body, setBody] = useState(''); const [photos, setPhotos] = useState<string[]>([]);
  const send = () => !kind ? act.say('Choose what it is about.') : body.trim().length < 10 ? act.say('Tell us what is wrong, and where.') : act.run(() => cl.jobProblem(m.id, { kind, body: body.trim(), photos }), reload);
  return (
    <Card>
      <Button kind="quiet" title="Report a problem" onPress={() => setOpen(!open)} />
      {open ? <>
        <P>{`Tell us by ${longDay(m.report_until)} and we make it right.`}</P>
        <Choice label="What is it about?" value={kind} options={PROBLEM_KINDS} onChange={setKind} />
        <Field label="What is wrong, and where?" value={body} onChangeText={setBody} multiline maxLength={2000} />
        <PhotoPicker label="Photos" max={m.photos_max} photos={photos} onChange={setPhotos} />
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
          {p.visit?.date ? <P>{`${p.status === 'closed' ? 'We came back on' : 'We come back on'} ${longDay(p.visit.date)}${p.visit.start ? `, ${p.visit.start.slice(0, 5)}${p.visit.end ? ` to ${p.visit.end.slice(0, 5)}` : ''}` : ''}. There is nothing to pay.`}</P> : null}
          {p.answer ? <P>{`Our answer: ${p.answer}`}</P> : p.visit ? null : <P quiet>We answer by email within one business day.</P>}
        </Card>
      ))}
      {m.report_until ? <Problem m={m} reload={reload} /> : null}
    </>
  );
}
