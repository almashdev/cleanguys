import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/page-shell';
import { ClientForm } from '@/features/client/ClientForm';
import { BuyGift } from '@/features/client/gift/BuyGift';
import { field, labelCls } from '@/features/client/fields';
import { server } from '@/lib/db';
import { pageMeta } from '@/lib/meta';
import { dollars } from '@/lib/money';
import { SITE } from '@/lib/site';
import { giftBalance } from '@/server/actions/client-more';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'CleanGuys gift cards', description: 'Give a clean home. A CleanGuys gift card is emailed on the day you choose, works on any of our services and never expires.', path: '/gift-cards', noindex: true });

interface Shop { on: boolean; shown: boolean; min_cents: number; max_cents: number }
const day = (add = 0) => new Date(Date.now() + add * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });

// Buy a gift card and check what is left on one. Nothing here until an Admin turns sales on (Settings, Gift cards); with
// sales off again, the page keeps the balance check for the cards that are out.
export default async function GiftCards() {
  const s = await server<Shop>('gift_shop');
  if (!s.shown) notFound();
  const choices = [25, 50, 100, 200].filter((d) => d * 100 >= s.min_cents && d * 100 <= s.max_cents);
  return (
    <PageShell title="Gift cards" intro="Good for any CleanGuys service. Emailed on the day you choose. It never expires." trail={[['Gift cards']]} path="/gift-cards">
      <div className="grid gap-8 lg:grid-cols-5">
        <section aria-labelledby="buy" className="rounded-xl border border-border bg-card p-6 lg:col-span-3">
          <h2 id="buy" className="mb-4 font-heading text-2xl font-bold text-foreground">Buy a gift card</h2>
          {s.on ? <BuyGift choices={choices} min={dollars(s.min_cents)} max={dollars(s.max_cents)} today={day()} last={day(365)} />
            : <p className="text-foreground">Gift cards are not on sale right now. A card you already have still works.</p>}
        </section>
        <section aria-labelledby="balance" className="h-fit rounded-xl border border-border bg-card p-6 lg:col-span-2">
          <h2 id="balance" className="mb-4 font-heading text-2xl font-bold text-foreground">Check a balance</h2>
          <ClientForm action={giftBalance} label="Check" tone="quiet" testId="gift-balance">
            <label className={labelCls}>Gift card code<input name="code" required maxLength={40} autoComplete="off" placeholder="GC-0000-0000-0000-0000" className={`${field} uppercase`} /></label>
          </ClientForm>
          <p className="mt-4 text-sm text-muted-foreground">To use it, type the code on your quote after you sign, or on your invoice.</p>
        </section>
      </div>
    </PageShell>
  );
}
