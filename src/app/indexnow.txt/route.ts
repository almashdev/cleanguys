import { indexNowKey } from '@almash/kit/seo';
import { env } from '@/lib/env';

// The IndexNow key: Bing reads it here to check that our page notices (server/tick.ts) come from this site. Public by design, and
// made from the address, so no setting can leave it out (almash REQ-151).
export const dynamic = 'force-dynamic';
export const GET = () => new Response(indexNowKey(env.siteOrigin), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
