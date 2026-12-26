import { headers } from 'next/headers';
import { DOM_GUARD_SCRIPT } from '@almash/kit/client-error';
import { publicEnv } from '@/lib/public-env';

// Before React runs: the page survives the browser translating it (kit 0.1.7 client-error). Carries the request's nonce.
// The same head slot carries the public value the browser needs (the bot check's site key), read at run
// time so the build does not hold it.
export async function DomGuard() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <meta name="cg-env" content={JSON.stringify(publicEnv())} />
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: DOM_GUARD_SCRIPT }} />
    </>
  );
}
