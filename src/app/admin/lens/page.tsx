import '@almash/kit/lens/lens.css';
import { LensPanel } from '@almash/kit/lens';
import { PageTitle } from '@/features/staff/ui';
import { ADMIN_COPY } from '@/features/admin/copy';
import { requireAdmin } from '@/server/session';

// Admin > Lens (REQ-103, kit 0.41.0): where people click and get stuck on the public pages, replays, heat maps, visits from AI
// answer engines, and a Watch page on a live visitor. Only visitors who pressed OK on the cookie notice; nothing typed is kept.
export const metadata = { title: 'Lens', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function LensPage() {
  await requireAdmin('/admin/lens');
  return (
    <>
      <PageTitle title={ADMIN_COPY.lens.title} sub={ADMIN_COPY.lens.sub} />
      <LensPanel admin />
    </>
  );
}
