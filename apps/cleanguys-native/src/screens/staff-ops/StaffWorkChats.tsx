import { Share } from 'react-native';
import { Button, Card, Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import type { Chats } from '../../api/staff-ops';
import { Page, Section, when } from '../staff/parts';
import { OpsForm, openExternal, useOps } from './parts';

// The site's /staff/work-chats: join the WhatsApp groups and set the member tag, so everyone knows who is who. The
// invite opens in WhatsApp; the tag goes to the phone's share sheet, which has Copy.
export function StaffWorkChats() {
  const r = useOps<Chats>('work_chats', {}, 0); const c = r.data;
  return (
    <Page title={r.copy.title ?? 'Work chats'} sub={r.copy.sub} loading={r.loading} error={r.error} reload={r.reload}>
      {c ? <>
        <Section title="Your member tag">
          <P quiet>{r.copy.tagHelp}</P>
          <Card><P>{c.tag}</P></Card>
          <Button kind="quiet" title="Copy the tag" onPress={() => { Share.share({ message: c.tag }).catch(() => {}); }} />
        </Section>
        {c.groups.map((g, i) => (
          <Section key={g.grp} title={g.title} i={i + 1}>
            {g.joined_at ? <Note kind="ok">{`Joined and tagged ${when(g.joined_at)}.`}</Note> : null}
            {g.url ? <Button kind="quiet" title={`Open the ${g.title.toLowerCase()} invite`} onPress={() => openExternal(g.url!)} /> : <Empty title={c.admin ? r.copy.noLinkAdmin ?? '' : r.copy.noLinkStaff ?? ''} />}
            {g.url && !g.joined_at ? <OpsForm name="confirmWorkChat" label="Confirm" hidden={{ grp: g.grp }} onDone={() => r.reload()} fields={[{ k: 'joined', label: 'I joined the group', type: 'switch' }, { k: 'tag_set', label: 'I set my member tag', type: 'switch' }]} /> : null}
          </Section>
        ))}
      </> : null}
    </Page>
  );
}
