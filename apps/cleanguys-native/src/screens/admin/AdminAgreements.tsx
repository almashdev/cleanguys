import { useState } from 'react';
import { View } from 'react-native';
import { H2, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { LinkRow } from '../../ui/rows';
import { Chips, Fold, Page, Section, when } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/agreements: the text of each agreement. Change it, read it filled in, publish it as a new version, and
// ask companies that signed an older one to sign again. The words and the filled-in text come from the site.
interface Data {
  list: Array<{ kind: string; name: string; draft: boolean }>; copy: Copy;
  one: { kind: string; name: string; line: string; fields: Array<{ key: string; label: string; example: string }>; edit: { title: string; body: string }; draft: { seen: string } | null;
    preview: Array<{ t: string; text: string }>; versions: Array<{ version: number; title: string; body: string; at: string; by: string | null; line: string }> } | null;
  again: { on: boolean; ask: { id: string; line: string; what: string } | null; can_ask: boolean; line: string; after: string; first_day: string; companies: Array<{ id: string; name: string; line: string }>; copy: Record<string, string> } | null;
}

export function AdminAgreements({ params }: ScreenProps) {
  const go = useGo(); const [kind, setKind] = useState(params.kind ?? '');
  const r = useAdminRead<Data>('agreements', { kind }); const d = r.data; const C = d?.copy ?? ({} as Copy); const a = d?.one; const g = d?.again;
  return (
    <Page title={C.title ?? 'Agreements'} sub={C.sub} {...r}>
      {d && a ? <>
        <Chips label={C.texts ?? ''} value={a.kind} onChange={setKind} options={d.list.map((l) => [l.kind, `${l.name}${l.draft ? ' (draft)' : ''}`] as const)} />
        <Section title={a.name} i={0}>
          <P>{a.line}</P><P quiet>{C.legal}</P>
          <AdminForm key={a.kind} name="saveAgreement" label={C.save ?? ''} kind="quiet" keep hidden={{ kind: a.kind, seen: a.draft?.seen ?? '' }} onDone={r.reload}
            fields={[{ k: 'title', label: C.editTitle ?? '', max: 120, init: a.edit.title, need: 'the title' }, { k: 'body', label: C.editBody ?? '', type: 'area', max: 60000, init: a.edit.body, need: 'the text' }]} />
          <P quiet>{C.format}</P>
          <Fold on label={C.fields ?? ''}><View style={{ gap: space.s }}>{a.fields.map((f) => <P key={f.key}>{`{{${f.key}}} ${f.label}, like ${f.example}`}</P>)}</View></Fold>
          {a.draft ? <AdminForm name="dropAgreement" label={C.drop ?? ''} kind="quiet" hidden={{ kind: a.kind }} onDone={r.reload} /> : null}
        </Section>
        <Section title={C.preview} i={1}>
          <P quiet>{C.previewHint}</P>
          {a.preview.map((b, i) => (b.t === 'title' || b.t === 'h' ? <H2 key={i}>{b.text}</H2> : <P key={i}>{b.t === 'li' ? `• ${b.text}` : b.text}</P>))}
          {a.draft ? <AdminForm key={a.draft.seen} name="publishAgreement" label={C.publish ?? ''} hidden={{ kind: a.kind, seen: a.draft.seen }} fields={[{ k: 'read', label: C.read ?? '', type: 'switch' }]} onDone={r.reload} /> : null}
        </Section>
        <Section title={C.versions} i={2}>{a.versions.map((v) => (
          <View key={v.version} style={{ gap: space.s }}><P>{`Version ${v.version}, ${when(v.at)}${v.by ? `, ${v.by}` : ''}`}</P><P quiet>{v.line}</P>
            <Fold on label={`Read version ${v.version}`}><P>{v.title}</P><P>{v.body}</P></Fold></View>))}</Section>
        {g ? <Section title={g.copy.title} i={3}>
          {!g.on ? <P>{g.copy.off}</P> : <>
            <P>{g.ask ? g.ask.line : g.line}</P>
            {g.ask ? <AdminForm name="askAgainStop" label={g.copy.cancel ?? ''} kind="quiet" hidden={{ id: g.ask.id }} onDone={r.reload} /> : null}
            {g.can_ask ? <AdminForm name="askAgain" label={g.copy.send ?? ''} onDone={r.reload} fields={[{ k: 'what', label: g.copy.what ?? '', type: 'area', max: 1000, need: 'what changed' }, { k: 'due_on', label: g.copy.due ?? '', type: 'date', init: g.first_day, need: 'the date' }]} /> : null}
            <P quiet>{g.after}</P></>}
          {g.companies.map((c) => <LinkRow key={c.id} title={c.name} detail={c.line} onPress={() => go('StaffSub', { id: c.id })} />)}
        </Section> : null}
      </> : d ? <P>That agreement was not found.</P> : null}
    </Page>
  );
}
