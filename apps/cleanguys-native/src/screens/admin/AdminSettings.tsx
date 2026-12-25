import { View } from 'react-native';
import { P, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { words } from '../../api';
import { space } from '@almash/kit/native-app/theme';
import { Page, Section, useOpen, when } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/settings: the Admin's email rules, every price, limit and wording an Admin may change (by section),
// and the terms and privacy versions to approve. Each change is in the audit log with the old and the new value.
interface Setting { key: string; value: unknown; section: string; label: string; hint: string | null }
interface Legal { slug: string; version: number; title: string; approved_at: string | null }
interface Rule { template: string; label: string | null; default: 'now' | 'digest' | 'off'; mine: 'now' | 'digest' | 'off' | null; locked: boolean }
interface Data { settings: Setting[]; legal: Legal[]; emailRules: Rule[]; copy: Copy }
// the words of the kit's email rules card (@almash/kit/ui AdminEmailRules)
const WORD = { now: 'At once', digest: 'Daily email', off: 'Off' } as const;
const ruleName = (r: Rule) => r.label ?? words(r.template.replace(/^staff_/, ''));

export function AdminSettings() {
  const open = useOpen();
  const r = useAdminRead<Data>('settings'); const d = r.data; const C = d?.copy ?? ({} as Copy);
  const bySection = new Map<string, Setting[]>();
  for (const s of d?.settings ?? []) bySection.set(s.section, [...(bySection.get(s.section) ?? []), s]);
  return (
    <Page title={C.title ?? 'Settings'} sub={C.sub} {...r}>
      {d ? <>
        <Section title="Emails to you" i={0}>
          <P quiet>Staff emails to an Admin come in one daily email at 07:00, except those you choose to get at once (at most 3 an hour; more wait for the daily email). Security codes, legal notices, pay and receipts always come at once. Everything still shows in the bell.</P>
          {d.emailRules.length === 0 ? <Empty title="No staff emails yet." /> : d.emailRules.map((x) => (
            <View key={x.template} style={{ gap: space.s, paddingBottom: space.m }}>
              {x.locked ? <><P>{ruleName(x)}</P><P quiet>Always at once</P></> : <AdminForm name="emailRule" label={C.save} kind="quiet" keep hidden={{ template: x.template }} onDone={r.reload}
                fields={[{ k: 'mode', label: ruleName(x), type: 'select', init: x.mine ?? '', options: [['', `Default (${WORD[x.default]})`], ['now', WORD.now], ['digest', WORD.digest], ['off', WORD.off]] }]} />}
            </View>))}
        </Section>
        {[...bySection].map(([section, rows], i) => (
          <Section key={section} title={C.sections?.[section] ?? section} i={i + 1}>
            {rows.map((s) => (
              <View key={s.key} style={{ gap: space.s, paddingBottom: space.m }}>
                {s.hint ? <P quiet>{s.hint}</P> : null}
                <AdminForm name="saveSetting" label={C.save} kind="quiet" keep hidden={{ key: s.key, nullable: s.value === null ? '1' : '0' }} onDone={r.reload}
                  fields={[typeof s.value === 'boolean'
                    ? { k: 'value', label: s.label, type: 'select', init: String(s.value), options: [['true', C.on], ['false', C.off]] }
                    : { k: 'value', label: s.label, init: s.value === null ? '' : String(s.value), max: 4000 }]} />
              </View>))}
          </Section>))}
        <Section title={C.legal} i={bySection.size + 1}>
          {d.legal.map((l) => (
            <View key={`${l.slug}-${l.version}`} style={{ gap: space.s, paddingBottom: space.m }}>
              <Row title={`${l.title}, version ${l.version}`} detail={l.approved_at ? `${C.approved} ${when(l.approved_at)}` : C.draft} onPress={open(`/${l.slug}`) ?? undefined} />
              {l.approved_at ? null : <AdminForm name="approveLegal" label={C.approve} hidden={{ slug: l.slug, version: String(l.version) }} onDone={r.reload} />}
            </View>))}
        </Section>
      </> : null}
    </Page>
  );
}
