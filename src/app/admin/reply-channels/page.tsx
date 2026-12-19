import '@almash/kit/reply-watch/reply-watch.css';
import { ReplyChannelsTable, type ReplyChannelRow } from '@almash/kit/reply-watch';
import { PageTitle } from '@/features/staff/ui';
import { ADMIN_COPY } from '@/features/admin/copy';
import { door } from '@/lib/db';
import { requireAdmin } from '@/server/session';

// Admin > Reply channels (REQ-108, kit 0.37.0): each channel, when its last message came in and was answered, who answered this
// week, and how many waited past the window. A message with no reply in 10 minutes also opens a To do (job reply-watch).
export const metadata = { title: 'Reply channels', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function ReplyChannelsPage() {
  const me = await requireAdmin('/admin/reply-channels');
  const rows = await door<ReplyChannelRow[]>(me, 'admin_read', 'reply_channels');
  return (
    <>
      <PageTitle title={ADMIN_COPY.replyChannels.title} sub={ADMIN_COPY.replyChannels.sub} />
      <ReplyChannelsTable rows={rows} />
    </>
  );
}
