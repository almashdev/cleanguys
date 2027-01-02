import { View } from 'react-native';
import { Card, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { useGo } from '../../nav';
import { LinkRow } from '../../ui/rows';
import { Fold, ListPage, when } from '../staff/parts';
import { AdminForm, useAdminRead } from './parts';

// The site's /staff/supplier-prices, for an Admin: write to crew companies we do not work with yet, one message at a time.
// The reason we may write is kept for each address, and nothing goes out without the press of a person.
interface Message { id: string; subject: string; body: string; seen: string; state: string; state_word: string; by: string | null; sent_at: string | null; approved_at: string | null; answered_at: string | null; applied_at: string | null; answer: string | null }
interface Row { id: string; name: string; contact_name: string | null; email: string | null; phone: string | null; ours: string | null; stopped: boolean; block: string | null; basis: { basis: string; source: string; since: string } | null; basis_line: string | null; messages: Message[] }
interface Data { not_ready: string | null; day: string; subject: string; text: string; rows: Row[]; copy: Record<string, string>; basis_options: Array<[string, string]> }

export function AdminOutreach() {
  const go = useGo(); const r = useAdminRead<Data>('outreach'); const d = r.data; const C = d?.copy ?? {};
  return (
    <ListPage<Row> title={C.title ?? 'Write to new crew companies'} sub={d ? d.not_ready ?? C.sub : undefined} read={r} rows={d?.rows ?? []} empty={C.empty ?? ''} keyOf={(x) => x.id} top={<P quiet>{C.law}</P>}
      render={(x) => {
        const draft = x.messages.find((m) => m.state === 'draft'); const open = !x.stopped && !x.ours && Boolean(x.email);
        return (
          <View style={{ gap: space.m }}>
            {x.ours ? <LinkRow title={x.name} onPress={() => go('StaffSub', { id: x.ours! })} /> : <P>{x.name}</P>}
            <P quiet>{[x.contact_name, x.email ?? 'no email address yet', x.phone].filter(Boolean).join(' · ')}</P>
            {x.stopped ? <P>{C.stopped}</P> : null}
            {x.basis_line ? <P quiet>{x.basis_line}</P> : null}
            {open ? <AdminForm name="outreachBasis" label={C.basisSave ?? ''} kind="quiet" keep hidden={{ id: x.id }} onDone={r.reload} fields={[
              { k: 'basis', label: C.basis ?? '', type: 'select', options: d?.basis_options ?? [], init: x.basis?.basis ?? '', need: 'the reason' }, { k: 'source', label: C.source ?? '', max: 500, init: x.basis?.source ?? '', need: 'where and how' },
              { k: 'since', label: C.since ?? '', type: 'date', init: x.basis?.since ?? d?.day ?? '', need: 'the day' }, { k: 'no_refusal', label: C.refusal ?? '', type: 'switch' }]} /> : null}
            {x.messages.filter((m) => m.state !== 'draft').map((m) => (
              <View key={m.id} style={{ gap: space.s }}>
                <P>{`${m.state_word} · ${m.subject} · ${when(m.applied_at ?? m.answered_at ?? m.sent_at ?? m.approved_at)}${m.by ? ` · sent by ${m.by}` : ''}`}</P>{m.answer ? <P quiet>{m.answer}</P> : null}
                {m.state === 'waiting' ? <AdminForm name="outreachDo" label={C.back ?? ''} kind="quiet" hidden={{ id: m.id, do: 'back' }} onDone={r.reload} /> : null}
                {m.state === 'sent' ? <AdminForm name="outreachDo" label={C.answered ?? ''} kind="quiet" hidden={{ id: m.id, do: 'answered' }} onDone={r.reload} fields={[{ k: 'note', label: C.note ?? '', max: 500 }]} /> : null}
              </View>))}
            {draft ? <Card><P>{draft.subject}</P><P>{draft.body}</P>
              <AdminForm key={draft.seen} name="outreachApprove" label={C.send ?? ''} hidden={{ id: draft.id, seen: draft.seen }} onDone={r.reload} />
              <AdminForm name="outreachDo" label={C.drop ?? ''} kind="quiet" hidden={{ id: draft.id, do: 'drop' }} onDone={r.reload} /></Card> : null}
            {open && x.block && x.basis ? <P>{x.block}</P> : null}
            {d && !d.not_ready && !x.block ? <Fold on label={draft ? 'Change the message' : 'Write a message'}><AdminForm name="outreachSave" label={C.save ?? ''} keep hidden={{ id: x.id }} onDone={r.reload} fields={[
              { k: 'subject', label: C.subject ?? '', max: 120, init: draft?.subject ?? d.subject, need: 'the subject' }, { k: 'body', label: C.text ?? '', type: 'area', max: 4000, init: draft?.body ?? d.text, need: 'the message' }]} /></Fold> : null}
            {open ? <AdminForm name="outreachDo" label={C.stop ?? ''} kind="quiet" hidden={{ id: x.id, do: 'stop' }} onDone={r.reload} /> : null}
          </View>
        );
      }} />
  );
}
