import { ChatInbox } from '@almash/kit/chat/inbox';
import '@almash/kit/chat/chat.css';
import { mayChat } from '@/features/staff/menu';
import { PageTitle, Refused } from '@/features/staff/ui';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';

// Live chat inbox (kit chat, from CarmaCars): every visitor chat, the assistant's replies, hand-overs waiting for a person.
export default async function StaffChat() {
  const me = await requireStaff('/staff/chat');
  if (!mayChat(me.role)) return <Refused why="Your role does not include this." />;
  return (<><PageTitle title={COPY.chat.title} sub={COPY.chat.sub} /><ChatInbox /></>);
}
