import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { isoDay } from '@almash/kit/time';
import { Badge, P, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { Page, Section, useOpen } from '../staff/parts';
import { AdminForm, useAdminRead } from './parts';

// The site's /admin/academy (kit learn AcademySetup): pass mark and gate, everyone's progress, the paths, and each
// section's title, lessons and questions to edit. The words are the kit page's.
interface Data {
  settings: { pass_bps: number; gate: boolean };
  paths: Array<{ code: string; title: string; roles: string[]; sections: string[] }>;
  sections: Array<{ slug: string; title: string; blurb: string; edited: boolean;
    lessons: Array<{ id: string; sort: number; title: string; text: string }>;
    questions: Array<{ id: string; sort: number; prompt: string; options: string[]; answer: number; explain: string }> }>;
  progress: Array<{ staff_id: string; name: string; role: string; total: number; passed: number; attempts: number; last_at: string | null }>;
}
type Q = { id?: string; prompt: string; options: string[]; answer: number; explain: string };

/** The site's <details>: a row that opens its form. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <View style={{ gap: space.s }}><Row title={title} trailing={open ? 'Close' : 'Open'} onPress={() => setOpen(!open)} />{open ? children : null}</View>;
}
function QuestionForm({ op, slug, q, reload }: { op: 'question' | 'question_add'; slug?: string; q?: Q; reload: () => void }) {
  return <AdminForm name="academySave" label={op === 'question' ? 'Save question' : 'Add question'} kind="quiet" keep={op === 'question'} onDone={reload}
    hidden={{ op, ...(q?.id ? { id: q.id } : {}), ...(slug ? { slug } : {}) }} fields={[
      { k: 'prompt', label: 'Question', init: q?.prompt ?? '', max: 400, need: 'the question' },
      { k: 'options', label: 'Options (one per line, 2 to 6)', type: 'area', init: q?.options.join('\n') ?? '', need: 'the options' },
      { k: 'answer', label: 'Right option (its number in the list)', type: 'int', init: String(q ? q.answer + 1 : 1), need: 'the right option' },
      { k: 'explain', label: 'Why (shown after a try)', init: q?.explain ?? '', max: 600 }]} />;
}

export function AdminAcademy() {
  const open = useOpen();
  const r = useAdminRead<Data>('academy'); const d = r.data;
  const home = open('/staff/academy');
  return (
    <Page title="Academy setup" sub="The lessons and quizzes come from the repository (docs/academy). An edit here is kept when new content arrives; the section then shows Edited here." {...r}>
      {d ? <>
        {home ? <Row title="Academy" onPress={home} /> : null}
        <Section title="Pass mark and gate" i={0}>
          <AdminForm name="academySave" label="Save settings" keep hidden={{ op: 'settings' }} onDone={r.reload} fields={[
            { k: 'pass_pct', label: 'Pass mark (%)', type: 'int', init: String(Math.round(d.settings.pass_bps / 100)), need: 'the pass mark' },
            { k: 'gate', label: 'Gate: staff open only the academy and the guide until they pass their path', type: 'select', init: d.settings.gate ? 'on' : '', options: [['on', 'On'], ['', 'Off']] }]} />
        </Section>
        <Section title="Progress" i={1}>
          {d.progress.length === 0 ? <Empty title="No staff yet." /> : d.progress.map((p) => <Row key={p.staff_id} title={p.name}
            detail={`${p.role} · passed ${p.passed} of ${p.total} · ${p.attempts} attempts${p.last_at ? ` · last try ${isoDay(p.last_at)}` : ''}`} />)}
        </Section>
        <Section title="Paths" i={2}>
          {d.paths.length === 0 ? <P quiet>No path yet. Paths come from docs/academy/paths.json.</P> : d.paths.map((p) => <Row key={p.code} title={p.title}
            detail={`for ${p.roles.join(', ')}: ${p.sections.length ? p.sections.join(', ') : 'no sections yet'}`} />)}
        </Section>
        {d.sections.map((s, i) => (
          <Section key={s.slug} title={s.title} right={s.edited ? <Badge kind="warn">Edited here</Badge> : undefined} i={i + 3}>
            <AdminForm name="academySave" label="Save section" kind="quiet" keep hidden={{ op: 'section', slug: s.slug }} onDone={r.reload} fields={[
              { k: 'title', label: 'Title', init: s.title, max: 100, need: 'the title' }, { k: 'blurb', label: 'Blurb', init: s.blurb, max: 400 }]} />
            {s.lessons.map((l) => (
              <Fold key={l.id} title={`Lesson ${l.sort + 1}: ${l.title}`}>
                <AdminForm name="academySave" label="Save lesson" kind="quiet" keep hidden={{ op: 'lesson', id: l.id }} onDone={r.reload} fields={[
                  { k: 'title', label: 'Title', init: l.title, max: 100, need: 'the title' },
                  { k: 'scenes', label: 'Scenes (one per block; first line the caption, "- " lines are points, "Say:" is read aloud)', type: 'area', init: l.text, max: 8000, need: 'the scenes' }]} />
              </Fold>))}
            {s.questions.map((q) => (
              <Fold key={q.id} title={`Question ${q.sort + 1}: ${q.prompt}`}>
                <QuestionForm op="question" q={q} reload={r.reload} />
                <AdminForm name="academySave" label="Delete question" kind="quiet" hidden={{ op: 'question_delete', id: q.id }} onDone={r.reload} />
              </Fold>))}
            <Fold title="Add a question"><QuestionForm op="question_add" slug={s.slug} reload={r.reload} /></Fold>
          </Section>))}
      </> : null}
    </Page>
  );
}
