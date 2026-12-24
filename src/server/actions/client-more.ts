'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { server, showable } from '@/lib/db';
import { dollars } from '@/lib/money';
import { busy, payLink, said, SLOW, TOKEN } from '@/server/pay-link';
import { clientEmail } from '@/server/client';
import { rateKey } from '@/server/request';
import { storeFile } from '@/server/sub';
import type { ClientState } from '@/server/actions/client';

// Gift cards, book again and problem reports (0105 to 0107). The database holds every rule and is asked each time.
const v = (f: FormData, k: string, n: number) => String(f.get(k) ?? '').trim().slice(0, n);

export async function buyGift(_: ClientState, f: FormData): Promise<ClientState> {
  if (v(f, 'company_website', 200)) return { ok: true, message: 'Thanks. We got your order.' };   // a filled honeypot is a script
  if (await busy('gift-buy', 10)) return { ok: false, message: SLOW };
  const amount = v(f, 'amount', 12) === 'other' ? v(f, 'other_amount', 12) : v(f, 'amount', 12);
  let go: string;
  try {
    go = await payLink('gift_buy_begin', '', { amount, buyer_name: v(f, 'buyer_name', 120), buyer_email: v(f, 'buyer_email', 200), to_name: v(f, 'to_name', 120), to_email: v(f, 'to_email', 200), message: v(f, 'message', 400), send_on: v(f, 'send_on', 10) });
  } catch (e) { return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment.') }; }
  redirect(go);
}
/** Both ways a code can be tried share one count, so a code cannot be guessed. */
const guessing = () => busy('gift-code', 10);
export async function giftBalance(_: ClientState, f: FormData): Promise<ClientState> {
  if (await guessing()) return { ok: false, message: SLOW };
  try {
    const r = await server<{ balance_cents: number }>('gift_balance', { code: v(f, 'code', 40) });
    return { ok: true, message: r.balance_cents ? `This gift card holds ${dollars(r.balance_cents)}. It never expires.` : 'This gift card is used up.' };
  } catch (e) { return { ok: false, message: said(e, 'That did not work. Try again.') }; }
}
export async function useGift(_: ClientState, f: FormData): Promise<ClientState> {
  const token = v(f, 'token', 40), on = f.get('on') === 'invoice' ? 'invoice' : 'quote';
  if (!TOKEN.test(token)) return { ok: false, message: 'That page was not found.' };
  if (await guessing()) return { ok: false, message: SLOW };
  let r: { used_cents: number; left_cents: number };
  try { r = await server('gift_use', { on, token, code: v(f, 'code', 40), amount: v(f, 'amount', 12) }); } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again.') }; }
  revalidatePath(on === 'invoice' ? `/invoice/${token}` : `/q/${token}`);
  return { ok: true, message: `Paid ${dollars(r.used_cents)} with your gift card. ${r.left_cents ? `${dollars(r.left_cents)} is left on it.` : 'It is used up now.'}` };
}

export async function bookAgain(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await clientEmail();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  try {
    const r = await server<{ number: string; again?: boolean }>('client_book_again', { email, job_id: v(f, 'job_id', 40), rate_key: (await rateKey()) ?? '' });
    revalidatePath('/account');
    return { ok: true, message: r.again ? `We already have your request ${r.number}. Your quote comes by email.` : `Request ${r.number} sent. Your quote comes by email within one business day.` };
  } catch (e) { return { ok: false, message: showable(e) }; }
}

export async function reportProblem(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await clientEmail();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  const id = v(f, 'job_id', 40);
  if (await busy('problem', 10)) return { ok: false, message: SLOW };
  // asked before any photo is stored: a file is kept only for a job of this client that can still be reported
  const job = await server<{ report_until: string | null; photos_max: number } | null>('client_job_more', { email, job_id: id }).catch(() => null);
  if (!job) return { ok: false, message: 'That job was not found.' };
  const body = v(f, 'body', 2000), kind = v(f, 'kind', 20);
  const files = f.getAll('photos').filter((x): x is File => typeof x === 'object' && x.size > 0);
  if (files.length > job.photos_max) return { ok: false, message: `Add up to ${job.photos_max} photos.` };
  const keys: string[] = [];
  if (job.report_until && kind && body.length >= 10) for (const file of files) {
    const s = await storeFile(file, `evidence/${id}`, 'photo');
    if (!s.ok) return s;
    keys.push(s.key);
  }
  try { await server('client_problem_add', { email, job_id: id, kind, body, photo_keys: keys }); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath(`/account/jobs/${id}`);
  return { ok: true, message: 'Thank you. Our dispatch team looks at it and answers by email within one business day.' };
}
