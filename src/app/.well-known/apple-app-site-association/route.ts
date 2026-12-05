import { appleAssociation } from '@/features/mobile/app-links';

export const dynamic = 'force-dynamic';
export function GET() {
  const body = appleAssociation(process.env.APPLE_TEAM_ID);
  return body ? new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } }) : new Response('Not found', { status: 404 });
}
