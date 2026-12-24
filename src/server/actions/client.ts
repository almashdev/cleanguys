'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { completeSignature, createSignRequest, signPage } from '@almash/kit/esign';
import { ensureCustomer, linkTokenHash, newLinkToken, payLinkFacts, settlePayLink, type FakePayments } from '@almash/kit/payments';
import { esignDb } from '@/integrations/esign';
import { payDb, payments } from '@/integrations/payments';
import { server, showable, Refusal } from '@/lib/db';
import { clientIp, rateKey } from '@/server/request';
import { clientEmail } from '@/server/client';

// What a client does by their private links (the quote, the agreement, the pay page, the invoice) and in their
// account. The link or the signed-in email is the key; every rule is checked again in the database. The card goes to
// the payment provider's own frame, never to this server.
export interface ClientState { ok: boolean; message: string }
const TOKEN = /^[0-9a-f-]{36}$/;
const said = (e: unknown, fallback: string) => (e instanceof Refusal ? e.message : fallback);
async function busy(scope: string, max = 30): Promise<boolean> {
  const key = await rateKey();
  if (!key) return false;
  const r = await server<{ ok: boolean }>('rate_check', { key: `${scope}:${key}`, limit: max, window: '1 hour' }).catch(() => ({ ok: true }));
  return !r.ok;
}
const SLOW = 'That is a lot of tries in a short time. Wait a little and try again, or call us.';

interface Begin { payreq_id: string; reference: string; amount_cents: number; currency: string; description: string; party: { id: string; email: string; name: string }; customer_id: string | null }
/** One pay link for a deposit or an invoice, with its intent at the provider, then the pay page. */
async function payLink(name: 'deposit_begin' | 'invoice_pay_begin' | 'tip_begin', token: string, extra: Record<string, unknown> = {}): Promise<string> {
  const { adapter, provider } = payments();
  const link = newLinkToken();
  const b = await server<Begin>(name, { ...extra, token, token_sha256: await linkTokenHash(link) });
  // cards off: the link opens with the Interac e-Transfer steps instead of a card (no intent is made)
  if (provider === 'off') return `/pay/${link}`;
  const customerId = await ensureCustomer(adapter, payDb, b.party, b.customer_id);
  // the money is taken only after the server reads the payment back from the provider (captureChecked, r44 port)
  const intent = await adapter.createIntent({ amountCents: b.amount_cents, currency: b.currency, customerId, capture: 'manual', description: b.description,
    metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}` });
  await server('kit_payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
  return `/pay/${link}`;
}

// ------------------------------------------------------------------ the quote
export async function applyCode(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That quote was not found.' };
  if (await busy('code', 10)) return { ok: false, message: SLOW };
  try { await server('quote_code', { token, code: String(f.get('code') ?? '').slice(0, 20) }); } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again.') }; }
  revalidatePath(`/q/${token}`);
  return { ok: true, message: 'Code applied. Your new total is shown above.' };
}

/** Accept: the date and the terms, then the service agreement to sign (kit esign), then the deposit if there is one. */
export async function acceptQuote(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That quote was not found.' };
  if (await busy('accept')) return { ok: false, message: SLOW };
  let go: string;
  try {
    const b = await server<{ number: string; party_id: string; signer_name: string; signer_email: string; fields: Record<string, string | number>; site_id: string | null; company: string | null }>('quote_accept_begin',
      { token, date: String(f.get('date') ?? ''), terms: f.get('terms') === 'on' });
    // a partner site's client signs the partner agreement, in the company's name (0038)
    const r = await createSignRequest(esignDb, { kind: b.site_id ? 'partner_service_agreement' : 'service_agreement', subject: `quote:${b.number}`, partyId: b.party_id, signerName: b.signer_name, signerEmail: b.signer_email,
      fields: b.fields, expiresIn: '2 days', footer: `${b.site_id ? b.company ?? 'Service' : 'CleanGuys'} quote ${b.number}` });
    await server('quote_sign_link', { token, sign_request_id: r.id });
    go = `/sign/${r.token}?q=${token}`;
  } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again in a moment, or reply to the quote email.') }; }
  redirect(go);
}

export async function declineQuote(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That quote was not found.' };
  if (await busy('decline', 10)) return { ok: false, message: SLOW };
  try { await server('quote_decline', { token, reason: String(f.get('reason') ?? '').slice(0, 500) }); } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again.') }; }
  revalidatePath(`/q/${token}`);
  return { ok: true, message: 'Thanks for letting us know. Your quote is closed, and you can ask for a new one any time.' };
}

export async function payDeposit(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That quote was not found.' };
  if (await busy('pay', 20)) return { ok: false, message: SLOW };
  let go: string;
  try { go = await payLink('deposit_begin', token); } catch (e) { return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment, or reply to your quote email.') }; }
  redirect(go);
}

// ------------------------------------------------------------------ the agreement
export async function signAgreement(_: ClientState, f: FormData): Promise<ClientState> {
  const link = String(f.get('link') ?? '');
  const back = String(f.get('q') ?? '');
  if (await busy('sign', 20)) return { ok: false, message: SLOW };
  try {
    const facts = await signPage(esignDb, link);
    if (!facts || facts.status !== 'open') return { ok: false, message: 'This signing link is no longer open. Start again from your quote.' };
    const h = await headers();
    const r = await completeSignature(esignDb, link, facts, { method: 'typed', signedName: String(f.get('signed_name') ?? ''), consent: f.get('consent') === 'on',
      contentSha256: String(f.get('content') ?? ''), ip: clientIp(h), userAgent: (h.get('user-agent') ?? '').slice(0, 300) });
    if (!r.ok) return r;
  } catch (e) { return { ok: false, message: said(e, 'The signature did not save. Try again.') }; }
  redirect(f.get('back') === 'sub' ? '/subcontractor/onboarding?signed=1' : TOKEN.test(back) ? `/q/${back}?signed=1` : '/account');
}

// ------------------------------------------------------------------ invoices and the pay page
/** The tip a form asked for: one of the percent choices or an amount of the client's own (none: no tip). */
function tipOf(f: FormData): Record<string, string> {
  const c = String(f.get('tip_choice') ?? '');
  if (c === 'other') return { tip: String(f.get('tip_amount') ?? '').slice(0, 12) };
  return /^[0-9]{1,3}$/.test(c) && c !== '0' ? { tip_pct: c } : {};
}
export async function tipJob(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That tip link was not found.' };
  const tip = tipOf(f);
  if (!tip.tip && !tip.tip_pct) return { ok: false, message: 'Choose a tip or type an amount.' };
  if (await busy('tip', 20)) return { ok: false, message: SLOW };
  let go: string;
  try { go = await payLink('tip_begin', token, { ...tip, from: f.get('from') === 'account' ? 'account' : 'link' }); } catch (e) { return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment.') }; }
  redirect(go);
}
export async function payInvoice(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That invoice was not found.' };
  if (await busy('pay', 20)) return { ok: false, message: SLOW };
  let go: string;
  try { go = await payLink('invoice_pay_begin', token, tipOf(f)); } catch (e) { return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment, or reply to the invoice email.') }; }
  redirect(go);
}

/** After the card was confirmed in the provider's frame (and on the pay page's return): read it back and settle. */
export async function settlePayment(link: string): Promise<ClientState> {
  if (await busy('pay-settle', 60)) return { ok: false, message: SLOW };
  try {
    const f = await payLinkFacts(payDb, link);
    if (!f) return { ok: false, message: 'This payment link is not valid.' };
    if (f.status === 'paid') return { ok: true, message: '' };
    if (f.status !== 'open') return { ok: false, message: 'This payment link has expired. Start again from your quote or invoice.' };
    const r = await settlePayLink(payments().adapter, payDb, f);
    return r.ok ? { ok: true, message: '' } : { ok: false, message: r.message };
  } catch (e) { return { ok: false, message: said(e, 'The payment could not be confirmed. Nothing was charged twice: try again.') }; }
}

/** Tests and local work only: the fake provider plays the card frame with the provider's test cards. */
export async function payWithTestCard(_: ClientState, f: FormData): Promise<ClientState> {
  const { adapter, mode } = payments();
  if (mode !== 'fake') return { ok: false, message: 'That action is not available.' };
  const link = String(f.get('link') ?? '');
  const facts = await payLinkFacts(payDb, link);
  if (!facts?.intent_id || facts.status !== 'open') return { ok: false, message: 'This payment link is not open.' };
  try { await (adapter as FakePayments).confirm(facts.intent_id, { number: String(f.get('card') ?? '4242424242424242') }); }
  catch { /* a declined test card: settle records the failure and the client is told */ }
  const r = await settlePayment(link);
  revalidatePath(`/pay/${link}`);
  return r.ok ? r : { ok: false, message: r.message || 'The card was declined. Try another card.' };
}

// ------------------------------------------------------------------ the account
async function mine(): Promise<string | null> { return clientEmail(); }
/** The signed-in quote request: the same path as the website form (a lead, the request, a Sales To-do and the receipt
 *  email), with the client's own details. */
export async function askQuote(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  const v = (k: string, n: number) => String(f.get(k) ?? '').trim().slice(0, n);
  if (!v('service', 60)) return { ok: false, message: 'Choose a service.' };
  if (!v('address', 200)) return { ok: false, message: 'Write the address of the property.' };
  try {
    const me = await server<{ customer: { name: string | null; phone: string | null } | null }>('client_account', { email });
    await server('submit_quote_request', { service: v('service', 60), email, name: me.customer?.name ?? '', phone: me.customer?.phone ?? '', address: v('address', 200), city: v('city', 80),
      preferred_date: v('preferred_date', 10), message: v('notes', 2000), path: '/account/request', source: 'account', rate_key: (await rateKey()) ?? '' });
  } catch (e) { return { ok: false, message: showable(e) }; }
  redirect('/account?requested=true');
}
export async function askChange(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  const id = String(f.get('job_id') ?? '');
  try {
    await server('job_change_ask', { email, job_id: id, kind: String(f.get('kind') ?? ''), date: String(f.get('date') ?? ''), hours: String(f.get('hours') ?? ''), note: String(f.get('note') ?? '').slice(0, 500) });
  } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath(`/account/jobs/${id}`);
  return { ok: true, message: 'Request sent. Our dispatch team answers by email within one business day.' };
}
export async function cancelJob(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  if (f.get('confirm') !== 'on') return { ok: false, message: 'Tick the box to confirm the cancellation terms.' };
  const id = String(f.get('job_id') ?? '');
  try { await server('job_cancel_client', { email, job_id: id, confirm_fee_cents: Number(f.get('fee') ?? -1), reason: String(f.get('reason') ?? '').slice(0, 300) }); }
  catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath(`/account/jobs/${id}`);
  revalidatePath('/account');
  return { ok: true, message: 'Your job is cancelled. The details are on their way by email.' };
}
export async function saveProfile(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  const [month, day] = [f.get('birth_month'), f.get('birth_day')];
  // sent only when the form asked for it; one half of a date is refused by the database
  const birthday = month === null ? {} : { birthday: month || day ? `${String(month)}-${String(day ?? '')}`.slice(0, 10) : '' };
  try { await server('client_profile_save', { ...birthday, email, name: String(f.get('name') ?? ''), phone: String(f.get('phone') ?? ''), address: String(f.get('address') ?? ''), city: String(f.get('city') ?? ''), texts_on: f.get('texts_on') === 'on' }); }
  catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/account/settings');
  return { ok: true, message: 'Saved.' };
}
export async function saveContact(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  const id = String(f.get('job_id') ?? '');
  try { await server('client_contact_save', { email, job_id: id, name: String(f.get('name') ?? '').slice(0, 120), phone: String(f.get('phone') ?? '').slice(0, 30) }); }
  catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath(`/account/jobs/${id}`);
  return { ok: true, message: 'Saved. The crew sees this contact on the day.' };
}
/** The client's own rating of a finished job (1 to 5 stars and a few words). A low rating reaches Dispatch as a flag. */
export async function rateJob(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  const id = String(f.get('job_id') ?? '');
  try { await server('client_rate_job', { email, job_id: id, stars: String(f.get('stars') ?? ''), note: String(f.get('note') ?? '').slice(0, 1000) }); }
  catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath(`/account/jobs/${id}`);
  return { ok: true, message: 'Thank you. Your rating is saved.' };
}
export async function setRepeat(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  try { await server('client_series_set', { email, id: String(f.get('id') ?? ''), status: String(f.get('status') ?? ''), reason: String(f.get('reason') ?? '').slice(0, 300) }); }
  catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/account');
  return { ok: true, message: 'Saved. Our dispatch team was told.' };
}
export async function deleteAccount(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  if (String(f.get('confirm') ?? '').trim().toLowerCase() !== 'delete') return { ok: false, message: 'Type DELETE to confirm.' };
  try { await server('client_delete', { email }); } catch (e) { return { ok: false, message: showable(e) }; }
  const { deleteClientSignIn } = await import('@/server/client');
  await deleteClientSignIn();
  redirect('/?account=deleted');
}
