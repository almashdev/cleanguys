import { Inbox } from '@almash/kit/inbox/Inbox';
import '@almash/kit/inbox/inbox.css';
import { Answering } from '@/features/staff/Answering';
import { PageTitle } from '@/features/staff/ui';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';
import { env } from '@/lib/env';

// One inbox (0233, kit inbox): website chat, email and forms, one conversation a person. Who waits comes first.
export default async function InboxPage() {
  await requireStaff('/staff/inbox');
  return <><PageTitle title={COPY.inbox.title} sub={COPY.inbox.sub} /><Answering><Inbox subject={COPY.inbox.subject} /></Answering>
    <p className="mt-4 text-sm text-slate-700">{COPY.inbox.line} <a className="font-semibold underline" href={`${env.hubPublicUrl}/unanswered`}>Open the hub</a></p></>;
}
