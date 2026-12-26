import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, showable } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { giftPaidByHand, giveBackGift, giveGift, sendGiftAgain, voidGift } from '@/server/actions/client-desk';
import { requireStaff } from '@/server/session';

interface Gift { id: string; number: string; last4: string; source: 'sold' | 'free'; status: 'waiting' | 'active' | 'held' | 'void'; amount_cents: number; balance_cents: number; buyer: string | null; buyer_email: string | null; to_name: string | null; to_email: string; send_on: string | null;
  reason: string | null; void_reason: string | null; created_at: string; issued_by: string | null; moves: Array<{ kind: string; cents: number; after: number; reference: string | null; at: string }> }
interface Desk { on: boolean; min_cents: number; free_max_cents: number; owed_cents: number; sold_cents: number; used_cents: number; rows: Gift[] }
const input = 'mt-1 block min-h-11 w-full max-w-full rounded-md border border-slate-300 bg-white px-2 font-normal';
const lab = 'min-w-0 text-sm font-semibold';
const MOVE: Record<string, string> = { issue: 'Put on the card', use: 'Used', return: 'Came back from a refund', void: 'Voided', refund: 'Given back to the buyer' };

// The gift card desk: look a card up by code, number, name or email; give one free; record a payment by hand; send it
// again; void it. Finance and Admin act, Sales look up. The whole code is never shown to staff.
export default async function GiftCardDesk({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireStaff('/staff/gift-cards');
  const q = String((await searchParams).q ?? '').slice(0, 80);
  let d: Desk;
  try { d = await door<Desk>(me, 'staff_read', 'gift_cards', { q }); } catch (e) { return <><PageTitle title="Gift cards" /><Empty>{showable(e)}</Empty></>; }
  const act = me.role === 'finance' || me.role === 'admin';
  return (
    <>
      <PageTitle title="Gift cards" sub={`${d.on ? 'On sale on the website.' : 'Not on sale. An Admin turns them on in Settings, section Gift cards.'} Clients still hold ${dollars(d.owed_cents)}. Sold ${dollars(d.sold_cents)}, used ${dollars(d.used_cents)}.`} />
      <div className="space-y-6">
        {act ? <Card title="Give a gift card">
          <details><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Free card, up to {dollars(d.free_max_cents)}</summary>
            <div className="mt-3"><ActionForm action={giveGift} label="Give the card">
              <label className={lab}>Amount ($)<input name="amount" required inputMode="decimal" maxLength={12} className={input} /></label>
              <label className={lab}>Their name<input name="to_name" maxLength={120} className={input} /></label>
              <label className={lab}>Their email<input name="to_email" type="email" required maxLength={200} className={input} /></label>
              <label className={lab}>Email it on (empty: now)<input name="send_on" type="date" className={input} /></label>
              <label className={`${lab} basis-full`}>Message to them (optional)<input name="message" maxLength={300} className={input} /></label>
              <label className={`${lab} basis-full`}>Why (staff only)<input name="reason" required maxLength={300} className={input} /></label>
            </ActionForm></div></details>
        </Card> : null}
        <Card title="Look up a card">
          <form className="flex flex-wrap items-end gap-3" role="search"><label className={`${lab} flex-1 basis-60`}>Code, number, name or email<input name="q" defaultValue={q} maxLength={80} autoComplete="off" className={input} /></label>
            <button className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Look up</button>
            {q ? <Link href="/staff/gift-cards" className="inline-flex min-h-11 items-center text-sm underline">Show all</Link> : null}</form>
          {d.rows.length ? <Listed id="gift-cards" find={false} filters={['Status', 'From']} by={d.rows.map((g) => ({ For: g.to_name ?? g.to_email, Added: when(g.created_at), Status: g.status, From: g.source === 'free' ? 'Given free' : 'Bought' }))}><ul className="mt-4 divide-y divide-slate-100" data-testid="gift-rows">{d.rows.map((g) => (
            <li key={g.id} className="space-y-2 py-4 text-sm">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-semibold">{g.number}</span><Pill value={g.status} /><span>{dollars(g.balance_cents)} of {dollars(g.amount_cents)} left</span><span className="text-slate-700">code ends {g.last4}</span></p>
              <p className="break-words text-slate-700">{g.source === 'free' ? `Given free by ${g.issued_by ?? 'staff'}: ${g.reason ?? ''}` : `Bought by ${g.buyer ?? ''}, ${g.buyer_email ?? ''}`} · for {g.to_name ? `${g.to_name}, ` : ''}{g.to_email} · {g.send_on ? `emailed ${longDay(g.send_on)}` : when(g.created_at)}</p>
              {g.void_reason ? <p className="text-slate-700">Voided: {g.void_reason}</p> : null}
              {g.moves.length ? <details><summary className="min-h-11 cursor-pointer content-center font-semibold">History ({g.moves.length})</summary><ul className="space-y-1">{g.moves.map((m, i) => <li key={i}>{when(m.at)} · {MOVE[m.kind] ?? m.kind} {dollars(Math.abs(m.cents))}{m.reference && m.reference !== g.number ? ` on ${m.reference}` : ''} · {dollars(m.after)} left</li>)}</ul></details> : null}
              {act && g.status === 'waiting' ? <ActionForm action={giftPaidByHand} label="Record the payment" hidden={{ id: g.id }}>
                <label className={lab}>Paid by<select name="method" className={input}><option value="etransfer">Interac e-Transfer</option><option value="cash">Cash</option><option value="cheque">Cheque</option></select></label></ActionForm> : null}
              {act && g.status === 'active' ? <details><summary className="min-h-11 cursor-pointer content-center font-semibold">Send it again</summary><ActionForm action={sendGiftAgain} label="Send again" tone="quiet" hidden={{ id: g.id }}>
                <label className={lab}>To another address (optional)<input name="to_email" type="email" maxLength={200} className={input} /></label></ActionForm></details> : null}
              {act && g.status !== 'void' ? <details><summary className="min-h-11 cursor-pointer content-center font-semibold">Void it</summary><ActionForm action={voidGift} label="Void the card" tone="quiet" hidden={{ id: g.id }}>
                <label className={lab}>Why<input name="reason" required maxLength={300} className={input} /></label></ActionForm></details> : null}
              {act && g.status === 'void' && g.source === 'sold' && g.balance_cents > 0 ? <div className="rounded-md bg-amber-50 p-3"><p className="mb-2">{dollars(g.balance_cents)} is still the buyer&apos;s. A card payment goes back to their card. For an e-transfer, send the money first.</p>
                <ActionForm action={giveBackGift} label="Give the money back" hidden={{ id: g.id }} /></div> : null}
            </li>))}</ul></Listed> : <div className="mt-4"><Empty>{q ? 'No gift card matches that.' : 'No gift card yet.'}</Empty></div>}
        </Card>
      </div>
    </>
  );
}
