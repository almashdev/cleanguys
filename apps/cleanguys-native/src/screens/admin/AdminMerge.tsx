import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, H2, Note, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { Empty } from '../../ui/rows';
import { phoneText } from '../../ui/phone';
import { Page, Section, when } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/merge: two accounts of one person become one. Find them, read what changes, press; each merge is listed with its way back.
interface Side { id: string; name: string | null; email: string; phone: string | null; city: string | null; company: string | null; jobs: number; addresses: string[] }
interface Merges { pairs: Array<{ keep: Side; gone: Side; why: string }>; found: Side[]; copy: Copy;
  merges: Array<{ id: string; kept: string; gone: string; at: string; by: string | null; rows: number; undone_at: string | null; can_undo: boolean }> }
interface Preview { keep: Side; gone: Side; moves: Array<{ label: string; n: number }>; fills: string[]; warnings: string[]; fingerprint: string; copy: Copy }
const SideText = ({ s }: { s: Side }) => <View style={{ gap: space.xs }}><P>{s.name ?? s.email}</P><P quiet>{[[s.email, ...s.addresses].join(', '), s.phone ? phoneText(s.phone) : null, s.company, s.city, `${s.jobs} job${s.jobs === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</P></View>;

function Look({ keep, gone, back, swap }: { keep: string; gone: string; back: () => void; swap: () => void }) {
  const r = useAdminRead<Preview>('mergePreview', { keep, gone }); const v = r.data, C = v?.copy ?? ({} as Copy);
  const [done, setDone] = useState(false);
  // after the merge the other account is gone, so the preview is not read again
  if (done) return <Page title={C.title ?? 'Merge accounts'}><Note kind="ok">{C.done}</Note><Button title="Back to the list" onPress={back} /></Page>;
  return (
    <Page title={C.look ?? 'Look at the merge'} {...r}>
      {v ? <>
        <Section title={C.kept ?? ''} i={0}><SideText s={v.keep} /></Section>
        <Section title={C.gone ?? ''} i={1}><SideText s={v.gone} /><Button kind="quiet" title={C.swap ?? ''} onPress={swap} /></Section>
        <Section title={C.moves ?? ''} i={2}><P>{v.moves.length ? v.moves.map((m) => `${m.n} ${m.label}`).join(', ') : C.nothing}</P>{v.fills.length ? <><H2>{C.fills}</H2><P>{v.fills.join(', ')}</P></> : null}</Section>
        <Section title={C.checks ?? ''} i={3}>{[...v.warnings, C.signIn ?? ''].map((w) => <P key={w}>{w}</P>)}
          <AdminForm name="merge" label={C.go ?? ''} hidden={{ keep, gone, fingerprint: v.fingerprint }} onDone={() => setDone(true)} /></Section>
      </> : null}
      <Button kind="quiet" title="Back to the list" onPress={back} />
    </Page>);
}

export function AdminMerge() {
  const [typed, setTyped] = useState(''), [q, setQ] = useState(''), [keep, setKeep] = useState<Side | null>(null), [pair, setPair] = useState<[string, string] | null>(null);
  const r = useAdminRead<Merges>('merges', { q }); const d = r.data, C = d?.copy ?? ({} as Copy);
  const back = () => { setPair(null); setKeep(null); setQ(''); setTyped(''); void r.reload(); };
  if (pair) return <Look key={pair.join()} keep={pair[0]} gone={pair[1]} back={back} swap={() => setPair([pair[1], pair[0]])} />;
  const found = (d?.found ?? []).filter((x) => x.id !== keep?.id);
  return (
    <Page title={C.title ?? 'Merge accounts'} sub={C.sub} {...r}>
      {d ? <>
        <Section title={keep ? `${C.step2} ${keep.name ?? keep.email}` : (C.find ?? '')} i={0}>
          <Field label={C.find ?? ''} value={typed} onChangeText={setTyped} placeholder={C.findHint} maxLength={80} autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={() => setQ(typed.trim())} />
          <Button title={C.search ?? ''} onPress={() => setQ(typed.trim())} />
          {keep ? <Button kind="quiet" title={C.clear ?? ''} onPress={back} /> : null}
          {q && !found.length ? <Empty title={C.noneFound ?? ''} /> : found.map((x) => <View key={x.id} style={{ gap: space.s, paddingTop: space.m }}><SideText s={x} /><Button kind="quiet" title={(keep ? C.into : C.keep) ?? ''} onPress={() => { if (keep) setPair([keep.id, x.id]); else { setKeep(x); setQ(''); setTyped(''); } }} /></View>)}
        </Section>
        {keep ? null : <Section title={C.pairs ?? ''} i={1}>{d.pairs.length ? d.pairs.map((x) => <View key={x.keep.id + x.gone.id} style={{ gap: space.s, paddingBottom: space.m }}><P quiet>{x.why}</P><SideText s={x.keep} /><SideText s={x.gone} /><Button kind="quiet" title={C.look ?? ''} onPress={() => setPair([x.keep.id, x.gone.id])} /></View>) : <Empty title={C.noPairs ?? ''} />}</Section>}
        <Section title={C.past ?? ''} i={2}>{d.merges.length ? d.merges.map((m) => <View key={m.id} style={{ gap: space.s, paddingBottom: space.m }}><P>{`${m.gone} into ${m.kept}`}</P><P quiet>{`${when(m.at)}${m.by ? ` by ${m.by}` : ''}${m.undone_at ? ` · ${C.wasUndone} ${when(m.undone_at)}` : ''}`}</P>
          {m.can_undo ? <AdminForm name="mergeUndo" label={C.undo ?? ''} kind="quiet" hidden={{ id: m.id }} onDone={r.reload} /> : null}</View>) : <Empty title={C.noPast ?? ''} />}</Section>
      </> : null}
    </Page>);
}
