import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Note, P, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { bps, passedCount, STATUS_WORDS, type AcademyHome } from '../../api/staff-ops';
import { useGo } from '../../nav';
import { Page, Section, useOpen } from '../staff/parts';
import { ops } from './parts';

// The site's /staff/academy (kit learn academy): short lessons for the person's role, each section ending with a quiz.
// Pass a quiz to open the next section.
export function StaffAcademy() {
  const go = useGo(); const open = useOpen();
  const [h, setH] = useState<AcademyHome | null>(null); const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await ops.academy<AcademyHome>({ op: 'home' }); if (r.ok) { setH(r.data); setError(null); } else setError(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const mine = (h?.paths ?? []).filter((p) => p.mine); const shown = mine.length ? mine : h?.paths ?? [];
  const setup = open('/admin/academy');
  return (
    <Page title="Academy" sub={h ? `Short lessons for your role, each section ending with a quiz. Pass a quiz with ${bps(h.pass_bps)} or more to open the next section. You can retake a quiz as often as you like.` : undefined} loading={!h && !error} error={error} reload={load}>
      {h ? <>
        {h.gate && !h.admin ? <Note kind="warn">Finish your path to open the rest of the portal.</Note> : null}
        {setup && h.admin ? <Button kind="quiet" title="Academy setup" onPress={setup} /> : null}
        {shown.length === 0 ? <Empty title="There is no path for your role yet. Lessons show here once they are written." /> : null}
        {shown.map((p, i) => (
          <Section key={p.code} title={p.title} i={i} right={<P quiet>{`${passedCount(p.sections)} of ${p.sections.length} passed`}</P>}>
            {p.blurb ? <P quiet>{p.blurb}</P> : null}
            {p.sections.length === 0 ? <P quiet>This path has no sections yet.</P> : (
              <View style={{ gap: space.xs }}>
                {p.sections.map((s) => <Row key={s.slug} title={s.title} detail={`${s.lessons} lessons, ${s.questions} questions${s.best_bps != null ? `, best score ${bps(s.best_bps)}` : ''}`} trailing={STATUS_WORDS[s.status] ?? s.status} onPress={s.status === 'locked' ? undefined : () => go('StaffAcademySection', { slug: s.slug })} />)}
              </View>
            )}
          </Section>
        ))}
      </> : null}
    </Page>
  );
}
