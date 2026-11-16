import { server } from '@/lib/db';
import { jobIcs, type IcsJob } from '@/lib/ics';

export const dynamic = 'force-dynamic';
// A job's calendar invite. The link is the key: a random token per job, in the booked email and on the job page.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) return new Response('Not found', { status: 404 });
  const j = await server<IcsJob | null>('job_ics', { token });
  if (!j) return new Response('Not found', { status: 404 });
  return new Response(jobIcs(j, new URL(req.url).hostname), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="${j.job_number}.ics"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' }
  });
}
