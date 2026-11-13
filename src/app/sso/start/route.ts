import { beginSignIn } from '@almash/kit/sso';
import { env } from '@/lib/env';

// Step 2 of hub sign-in: a random state and nonce in a short cookie, then off to the hub.
export async function GET(req: Request) {
  const next = new URL(req.url).searchParams.get('next');
  const flow = beginSignIn({ slug: env.slug, hubPublicUrl: env.hubPublicUrl, next });
  const cookie = env.secureCookies ? flow.cookie : flow.cookie.replace('__Host-cleanguys_sso', 'cleanguys_sso').replace('; Secure', '');
  return new Response(null, { status: 302, headers: { location: flow.url, 'set-cookie': cookie, 'cache-control': 'no-store' } });
}
