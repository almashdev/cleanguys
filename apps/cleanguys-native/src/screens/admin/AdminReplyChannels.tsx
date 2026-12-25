import { P, Badge } from '@almash/kit/native-app/ui';
import { ago, HEALTH_WORDS, replyHealth, type ReplyChannelRow } from '@almash/kit/reply-watch/model';
import { Page, Section } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';

// REQ-108: the site's /admin/reply-channels, natively. Same rows and words as the web table (kit reply-watch model).
interface Data { rows: ReplyChannelRow[]; copy: Copy }
export function AdminReplyChannels() {
  const r = useAdminRead<Data>('replyChannels'); const d = r.data; const now = new Date();
  return (
    <Page title={d?.copy.title ?? 'Reply channels'} sub={d?.copy.sub} {...r}>
      {d ? d.rows.map((c, i) => {
        const h = replyHealth(c);
        return (
          <Section key={c.channel} title={c.label} i={i}>
            <Badge kind={h === 'ok' ? 'ok' : h === 'off' ? 'accent' : 'warn'}>{HEALTH_WORDS[h]}</Badge>
            {c.missing && !c.connected ? <P quiet>{c.missing}</P> : null}
            <P>{c.last_in ? `Last message in ${ago(c.last_in, now)}, last reply ${ago(c.last_reply, now)}` : 'No message yet'}</P>
            <P>{`This week: ${c.code_7d} by code, ${c.assistant_7d} by the assistant, ${c.person_7d} by a person`}</P>
            <P>{`Waiting over ${c.window_minutes} min: ${c.unanswered}`}</P>
          </Section>);
      }) : null}
    </Page>
  );
}
