import Link from 'next/link';
import { card } from '@/features/client/labels';
import { ShareLink } from '@/features/client/refer/ShareLink';
import { server } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';

interface Refer { on: boolean; url: string; percent: number; amount_cents: number; year_max: number; waiting: number; earned: number; codes: Array<{ code: string; label: string; ends_on: string }> }

/** On the account home: send a friend, and the links to the documents and the gift cards. */
export async function AccountMore({ email }: { email: string }) {
  const [r, shop] = await Promise.all([server<Refer | null>('client_refer', { email }).catch(() => null), server<{ on: boolean; shown: boolean }>('gift_shop').catch(() => null)]);
  return (
    <>
      {r && (r.on || r.codes.length) ? (
        <section aria-labelledby="refer"><h2 id="refer" className="mb-2 text-sm font-semibold text-foreground">Send a friend</h2>
          <div className={`${card} space-y-3 text-sm`} data-testid="refer">
            {r.on ? <><p>Your friend gets {r.percent}% off their first job. You get {dollars(r.amount_cents)} off your next one when that job is paid, up to {r.year_max} friends a year.</p>
              <ShareLink url={r.url} text={`Here is ${r.percent}% off your first job with CleanGuys.`} /></> : null}
            {r.waiting || r.earned ? <p>{r.waiting ? `${r.waiting} ${r.waiting === 1 ? 'friend has' : 'friends have'} asked for a quote. ` : ''}{r.earned ? `${r.earned} earned this year.` : ''}</p> : null}
            {r.codes.map((c) => <p key={c.code}>{c.label}: <strong>{c.code}</strong>, one use, until {longDay(c.ends_on)}</p>)}
          </div></section>
      ) : null}
      <nav aria-label="More" className="flex flex-wrap gap-x-6 text-sm"><Link href="/account/documents" className="inline-flex min-h-11 items-center font-semibold text-primary underline">All documents and receipts</Link>
        {shop?.shown ? <Link href="/gift-cards" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Gift cards</Link> : null}</nav>
    </>
  );
}
