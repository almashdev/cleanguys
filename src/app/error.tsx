'use client';
import { useEffect, useState } from 'react';
import { recoverInBrowser } from '@almash/kit/client-error';
import { LOOKING } from '@/lib/view-cookie';

// The error page says whose problem it is (ours) and what to do; the error itself is reported by path and message only.
// A page of an older deploy or a busy server reloads once by itself and is not reported (CarmaCars Release 46).
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const look = error.message === LOOKING; // the proxy refused a press while an Admin looks at an account
  const [reloading] = useState(() => !look && recoverInBrowser(error));
  useEffect(() => {
    if (reloading || look) return;
    void fetch('/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: location.pathname, message: error.message.slice(0, 200), stack: error.stack?.slice(0, 4000), digest: error.digest }), keepalive: true }).catch(() => {});
  }, [error, reloading, look]);
  if (reloading) return (
    <section className="mx-auto max-w-3xl px-4 pt-40 pb-24 text-center" role="status">
      <h1 className="font-heading text-4xl font-bold text-foreground md:text-5xl">Loading the latest version</h1>
      <p className="mt-6 text-xl text-muted-foreground">One moment, the page reloads by itself.</p>
    </section>
  );
  if (look) return (
    <section data-testid="look-refused" role="alert" className="mx-auto max-w-3xl px-4 pt-40 pb-24 text-center">
      <h1 className="font-heading text-4xl font-bold text-foreground md:text-5xl">Nothing was changed</h1>
      <p className="mt-6 text-xl text-muted-foreground">{LOOKING}</p>
      <button type="button" onClick={reset} className="mt-8 min-h-14 rounded-md bg-primary px-8 text-xl font-semibold text-primary-foreground">Back to the page</button>
    </section>
  );
  return (
    <section data-testid="error-panel" className="mx-auto max-w-3xl px-4 pt-40 pb-24 text-center">
      <h1 className="font-heading text-4xl font-bold text-foreground md:text-5xl">Something went wrong on our side</h1>
      <p className="mt-6 text-xl text-muted-foreground">Nothing you typed was lost on other pages. Try again, or call us and we will help right away.</p>
      <button type="button" onClick={reset} className="mt-8 min-h-14 rounded-md bg-primary px-8 text-xl font-semibold text-primary-foreground">Try again</button>
    </section>
  );
}
