'use server';
import { choicesFromForm, CLIENT_NOTICE_COPY } from '@/features/notices/choices';
import { dateAnswered } from '@/features/client/labels';
import type { SetQuote } from '@/server/capture';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { completeSignature, createSignRequest, signPage } from '@almash/kit/esign';
import { isLinkToken, linkTokenHash, payLinkFacts, payLinkTrouble, settlePayLink, type FakePayments } from '@almash/kit/payments';
import { planPaid } from '@almash/kit/plans/run';
import { esignDb } from '@/integrations/esign';
import { cardRefused, payDb, payments } from '@/integrations/payments';
import { Refusal, server, showable } from '@/lib/db';
import { clientIp, rateKey } from '@/server/request';
import { busy, payLink, said, SLOW, TOKEN } from '@/server/pay-link';
import { clientEmail } from '@/server/client';
import type { FormChoice } from '@/server/actions/staff';

// What a client does by their private links (the quote, the agreement, the pay page, the invoice) and in their
// account. The link or the signed-in email is the key; every rule is checked again in the database. The card goes to
// the payment provider's own frame, never to this server.
export interface ClientState { ok: boolean; message: string; choices?: FormChoice[] }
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
  try { go = await payLink('deposit_begin', token); } catch (e) {
    // paid in another tab or by a colleague: the page that shows it, not an error
    if (e instanceof Refusal && e.message.includes('already paid')) redirect(`/q/${token}`);
    return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment, or reply to your quote email.') }; }
  redirect(go);
}
/** A closed quote asked for again in one tap: Sales gets one To do, however often it is pressed. */
export async function askQuoteAgain(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That quote was not found.' };
  if (await busy('quote-again', 10)) return { ok: false, message: SLOW };
  try { await server('quote_again', { token }); } catch (e) { return { ok: false, message: said(e, 'That did not send. Try again.') }; }
  revalidatePath(`/q/${token}`);
  return { ok: true, message: 'Asked. We send a fresh quote by email within one business day.' };
}
/** A signed quote whose day has passed before the deposit was paid: a new day, the same price. */
export async function pickNewDay(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That quote was not found.' };
  if (await busy('accept')) return { ok: false, message: SLOW };
  try { await server('quote_day', { token, date: String(f.get('date') ?? '').slice(0, 10) }); } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again.') }; }
  revalidatePath(`/q/${token}`);
  return { ok: true, message: 'Saved. Now pay the deposit to book it.' };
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
  try { go = await payLink('invoice_pay_begin', token, { ...tipOf(f), ...(f.get('save_card') === 'on' ? { save_card: true } : {}) }); } catch (e) {
    if (e instanceof Refusal && /already paid|was cancelled/.test(e.message)) redirect(`/invoice/${token}`);
    return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment, or reply to the invoice email.') }; }
  redirect(go);
}

/** The client says the e-Transfer is sent: Finance checks the bank, and the pages say it is on its way. */
export async function sentETransfer(_: ClientState, f: FormData): Promise<ClientState> {
  const link = String(f.get('link') ?? '');
  if (!isLinkToken(link)) return { ok: false, message: 'That payment was not found.' };
  if (await busy('pay', 20)) return { ok: false, message: SLOW };
  try { await server('etransfer_sent', { token_sha256: await linkTokenHash(link) }); } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again.') }; }
  revalidatePath(`/pay/${link}`);
  return { ok: true, message: 'Thank you. We check the bank and email you a receipt.' };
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
    // a plan's month (0131): Pro turns on now; if this fails the tick does it, the money is recorded already
    if (r.ok) await planPaid(payDb, f.reference).catch(() => false);
    return r.ok ? { ok: true, message: '' } : { ok: false, message: r.message };
  } catch (e) { return { ok: false, message: said(e, 'The payment could not be confirmed. Nothing was charged twice: try again.') }; }
}

/** The card form did not open in the client's browser: staff hear of it once for each payment, while its link is open. */
export async function cardFormTrouble(link: string, what: string): Promise<void> {
  if (!(await busy('card-trouble', 10))) await payLinkTrouble(payDb, link, what, cardRefused);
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
  let priced: string | null = null;
  try {
    const me = await server<{ customer: { name: string | null; phone: string | null } | null }>('client_account', { email });
    const r = await server<{ quote: SetQuote | null }>('submit_quote_request', { service: v('service', 60), email, name: me.customer?.name ?? '', phone: me.customer?.phone ?? '', address: v('address', 200), city: v('city', 80),
      preferred_date: v('preferred_date', 10), message: v('notes', 2000), path: '/account/request', source: 'account', verified: true, rate_key: (await rateKey()) ?? '' });
    priced = r.quote?.token ?? null;
  } catch (e) { return { ok: false, message: showable(e) }; }
  redirect(priced ? `/q/${priced}` : '/account?requested=true');
}
export async function askChange(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  const id = String(f.get('job_id') ?? ''), date = String(f.get('date') ?? '');
  try {
    await server('job_change_ask', { email, job_id: id, kind: String(f.get('kind') ?? ''), date, hours: String(f.get('hours') ?? ''), note: String(f.get('note') ?? '').slice(0, 500), anyway: String(f.get('anyway') ?? '') });
  } catch (e) {
    // the crew is not free that day: the nearest days it is free (0162)
    const choices = f.get('kind') === 'reschedule' ? await server<FormChoice[]>('client_free_days', { email, id, date }).catch(() => []) : [];
    return { ok: false, message: showable(e), choices };
  }
  revalidatePath(`/account/jobs/${id}`);
  return { ok: true, message: 'Request sent. Our dispatch team answers by email within one business day.' };
}
/** Yes or no to a new date Dispatch asked for. */
export async function answerDate(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  const id = String(f.get('job_id') ?? ''), accept = f.get('accept') === '1';
  let r: { status?: string } | null;
  try { r = await server('job_date_answer', { email, job_id: id, id: String(f.get('id') ?? ''), accept, note: String(f.get('note') ?? '').slice(0, 500) }); }
  catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath(`/account/jobs/${id}`);
  return { ok: true, message: dateAnswered(r?.status) };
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
/** What we send you (0240): every kind in one save. */
export async function saveNotices(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  try { await server('client_notices_save', { email, choices: choicesFromForm(f) }); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/account/settings');
  return { ok: true, message: CLIENT_NOTICE_COPY.saved };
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
/** The card of a repeat invoice comes off, from the account. Nothing is charged by itself after this. */
export async function cardOff(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  try { await server('client_card_off', { email, id: String(f.get('id') ?? '') }); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/account');
  return { ok: true, message: 'Your card is off. You pay each invoice yourself from now on.' };
}
export async function deleteAccount(_: ClientState, f: FormData): Promise<ClientState> {
  const email = await mine();
  if (!email) return { ok: false, message: 'Sign in again to continue.' };
  if (String(f.get('confirm') ?? '').trim().toLowerCase() !== 'delete') return { ok: false, message: 'Type DELETE to confirm.' };
  let gone: { also?: string[] };
  try { gone = await server<{ also?: string[] }>('client_delete', { email }); } catch (e) { return { ok: false, message: showable(e) }; }
  const { deleteClientSignIn, deleteMergedSignIns } = await import('@/server/client');
  await deleteMergedSignIns(gone?.also?.filter((x) => x !== email.toLowerCase()));
  await deleteClientSignIn();
  redirect('/?account=deleted');
}

// ------------------------------------------------------------------ a booked call (0257): the private link is the key
export async function bookCall(_: ClientState, f: FormData): Promise<ClientState> { return callChange('meeting_book', f); }
export async function cancelCall(_: ClientState, f: FormData): Promise<ClientState> { return callChange('meeting_cancel', f); }
async function callChange(what: 'meeting_book' | 'meeting_cancel', f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'This link does not work any more. Call us or write to us.' };
  if (await busy('call', 30)) return { ok: false, message: SLOW };
  let r: { when?: string };
  try { r = await server(what, { token, at: String(f.get('at') ?? ''), phone: String(f.get('phone') ?? '').slice(0, 30), topic: String(f.get('topic') ?? '').slice(0, 500) }); }
  catch (e) { return { ok: false, message: said(e, 'That did not save. Try again.') }; }
  revalidatePath(`/call/${token}`);
  return { ok: true, message: r.when ? `We call you on ${r.when} The details are in your email.` : 'The call is cancelled.' };
}
