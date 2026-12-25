import 'server-only';
import { door, server } from '@/lib/db';
import { dollars } from '@/lib/money';
import { askProcessor, type ReadyRefund } from '@/server/refund';

/** What is left on a voided card that was sold: back to the card it was bought with, or already sent by hand. A refusal of
 *  the door is thrown; the website's gift card desk and the app show the answer. */
export async function giveBackGiftCard(me: Parameters<typeof door>[0], id: string): Promise<{ ok: boolean; message: string }> {
  const r: ReadyRefund & { ready: boolean } = await door(me, 'staff_do', 'gift_give_back', { id });
  if (!r.ready) return { ok: true, message: 'Recorded as given back.' };
  const a = await askProcessor(r, {});
  // the processor's own message records it as well; the refund id keeps it to one row. A failed one is recorded too: the
  // next try then has a new key (0137)
  try { if (a.state !== 'unsure' && a.row) await server('kit_refund_event', { p: a.row }); }
  catch { return { ok: false, message: 'The answer was not saved here yet. Press the button again: it is never sent twice.' }; }
  if (a.state === 'unsure') return { ok: false, message: 'The card company gave no clear answer. Press the button again: it is never sent twice.' };
  if (a.state === 'refused') return { ok: false, message: `The refund did not go through: ${a.reason || 'try again'}.` };
  return { ok: true, message: `${dollars(Number(r.amount_cents))} is on its way back to the buyer's card.` };
}
