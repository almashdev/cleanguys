import { ChatInbox } from '@almash/kit/chat/inbox';
import '@almash/kit/chat/chat.css';
import { PageTitle } from '@/features/staff/ui';
import { requireStaff } from '@/server/session';

// Live chat inbox (kit chat, from CarmaCars): every visitor chat, the assistant's replies, hand-overs waiting for a person.
export default async function StaffChat() {
  await requireStaff('/staff/chat');
  return (<><PageTitle title="Live chat" sub="Visitors who write on the site. Take over when the assistant hands a chat to you." /><ChatInbox /></>);
}
