import { headers } from 'next/headers';
import { DOM_GUARD_SCRIPT } from '@almash/kit/client-error';
import { publicEnv } from '@/lib/public-env';

// Before React runs: the page survives the browser translating it (kit 0.1.7 client-error). Carries the request's nonce.
// The same head slot carries the public values the browser needs (bot-check site key, the sign-in service address and
// its public key), read at run time so the build holds none of them.
export async function DomGuard() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const p = publicEnv();
  return (
    <>
      <meta name="cg-env" content={JSON.stringify({ turnstile: p.turnstile, supabaseUrl: p.supabaseUrl, supabaseAnon: p.supabaseAnon })} />
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: DOM_GUARD_SCRIPT }} />
    </>
  );
}
