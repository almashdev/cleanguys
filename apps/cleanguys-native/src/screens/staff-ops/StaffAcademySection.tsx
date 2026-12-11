import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Card, Note, P, Photo, Row } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { allAnswered, bps, STATUS_WORDS, type Scene, type StudySection, type Visual } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { Page, Section } from '../staff/parts';
import { ops, SITE } from './parts';

// The site's /staff/academy/[slug] (kit learn study view): the section's lessons as scenes, a "Mark as read" on each, and
// the quiz. A try shows the score and which answers were right, with the reason.
function VisualView({ v }: { v: Visual }) {
  return (
    <View style={{ gap: space.s }}>
      <P>{v.heading}</P>
      {v.kind === 'flow' ? v.steps.map((s, i) => <Row key={i} title={`${i + 1}. ${s.label}`} />) : null}
      {v.kind === 'dodont' ? v.pairs.map((x, i) => <Card key={i}><Note kind="ok">{`Do: ${x.do}`}</Note><Note kind="bad">{`Do not: ${x.dont}`}</Note></Card>) : null}
      {v.kind === 'icons' ? v.items.map((x, i) => <Row key={i} title={x.text} />) : null}
      {v.kind === 'pic' ? <>
        <Photo uri={`${SITE}${v.src}`} alt={v.alt} ratio={v.w / v.h} />
        {(v.pins ?? []).map((p) => <P key={p.n} quiet>{`${p.n}. ${p.label}`}</P>)}
        {v.text ? <P quiet>{v.text}</P> : null}
      </> : null}
    </View>
  );
}
function SceneView({ s }: { s: Scene }) {
  return (
    <View style={{ gap: space.s }}>
      <P>{s.caption}</P>
      {s.say && s.say !== s.caption ? <P quiet>{s.say}</P> : null}
      {(s.points ?? []).map((p, k) => <P key={k}>{`• ${p}`}</P>)}
      {s.image ? <Photo uri={`${SITE}${s.image.src}`} alt={s.image.alt} /> : null}
      {s.visual ? <VisualView v={s.visual} /> : null}
    </View>
  );
}

export function StaffAcademySection({ params }: ScreenProps) {
  const slug = params.slug ?? '';
  const [sec, setSec] = useState<StudySection | null>(null); const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Array<number | null>>([]); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await ops.academy<StudySection>({ op: 'section', slug }); if (r.ok) { setSec(r.data); setAnswers((a) => (a.length === r.data.questions.length ? a : r.data.questions.map(() => null))); setError(null); } else setError(r.error); }, [slug]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  async function seen(id: string) { const r = await ops.academy({ op: 'seen', lesson: id }); if (!r.ok) setMsg(r.error); else { setMsg(null); load(); } }
  async function send() {
    if (!sec) return;
    if (!allAnswered(answers, sec.questions.length)) { setMsg('Answer every question, then send your answers.'); return; }
    setBusy(true); setMsg(null);
    const r = await ops.academy({ op: 'attempt', slug, answers }); setBusy(false);
    if (!r.ok) { setMsg(r.error); return; }
    setAnswers(sec.questions.map(() => null)); load();
  }
  if (!sec) return <Page title="Academy" loading={!error} error={error} reload={load} />;
  const last = sec.last;
  return (
    <Page title={sec.title} sub={sec.blurb || undefined}>
      <Badge kind={sec.status === 'passed' ? 'ok' : sec.status === 'locked' ? 'warn' : 'accent'}>{STATUS_WORDS[sec.status] ?? sec.status}</Badge>
      {sec.lessons.map((l, i) => (
        <Section key={l.id} title={`Lesson ${i + 1}: ${l.title}`} i={i} right={l.seen ? <P quiet>Read</P> : undefined}>
          {l.scenes.map((s, j) => <SceneView key={j} s={s} />)}
          {l.seen ? null : <Button kind="quiet" title="Mark as read" onPress={() => seen(l.id)} />}
        </Section>
      ))}
      <Section title="Quiz" i={sec.lessons.length}>
        {last ? <Note kind={last.passed ? 'ok' : 'bad'}>{`Your last try: ${last.correct} of ${last.total} right (${bps(last.score_bps)}). ${last.passed ? 'Passed.' : `The pass mark is ${bps(sec.pass_bps)}: read the lessons again and retake the quiz.`}`}</Note> : <P quiet>{`Answer every question. The pass mark is ${bps(sec.pass_bps)}.`}</P>}
        {sec.questions.length === 0 ? <P quiet>This section has no quiz yet.</P> : <>
          {sec.questions.map((q, i) => {
            const res = last?.results?.[i];
            return (
              <Card key={q.id}>
                <P>{`${i + 1}. ${q.prompt}`}</P>
                {q.options.map((o, k) => <Row key={k} title={o} trailing={answers[i] === k ? 'Chosen' : undefined} onPress={() => setAnswers((a) => a.map((x, n) => (n === i ? k : x)))} />)}
                {res ? <Note kind={res.right ? 'ok' : 'bad'}>{`${res.right ? 'Right last time.' : 'Wrong last time.'}${res.explain ? ` ${res.explain}` : ''}`}</Note> : null}
              </Card>
            );
          })}
          <Button title="Send my answers" busy={busy} onPress={send} />
        </>}
        {msg ? <Note kind="bad">{msg}</Note> : null}
      </Section>
    </Page>
  );
}
