// Every email CleanGuys sends, by catalogue code (app.notification_catalogue). Each returns its parts; the theme lays
// them out. Variables come from the database row; anything a person typed is escaped.
// from CarmaCars emails/src/emails: renter_* became client_*, booking request became quote request.
import { defineTemplates, markTogether } from '@almash/kit/email';
import { signMailWords, type SignMailCode } from '@almash/kit/sign-docs';
import { button, esc, facts, layout, p, safeUrl, THEME, type Brand, type Part } from './theme';

// Every template declares its category: the category decides consent, caps and quiet hours (every email leaves
// through Amazon SES). The same categories are in app.notification_catalogue; a test holds
// the two lists equal.
export const CATALOGUE = defineTemplates({
  account_sign_in_link: { category: 'account', subject: 'Your CleanGuys sign-in link' },
  account_security_notice: { category: 'account', subject: 'A change to your CleanGuys account' },
  account_merged: { category: 'account', subject: 'Your CleanGuys accounts are now one' },
  client_account_created: { category: 'transactional', subject: 'Welcome to CleanGuys' },
  client_continue_request: { category: 'transactional', subject: 'Finish your CleanGuys quote request' },
  client_message_received: { category: 'transactional', subject: 'We got your message' },
  client_request_declined: { category: 'transactional', subject: 'About your CleanGuys quote request' },
  client_deposit_waiting: { category: 'transactional', subject: 'One step left to book your CleanGuys job' },
  client_job_today: { category: 'transactional', subject: 'Your CleanGuys crew comes today' },
  client_date_proposed: { category: 'transactional', subject: 'Can we come on another day?' },
  client_date_reminder: { category: 'transactional', subject: 'Your new date waits for an answer' },
  client_date_expired: { category: 'transactional', subject: 'The new date we asked for is closed' },
  client_change_expired: { category: 'transactional', subject: 'The day you asked for has passed' },
  client_book_again: { category: 'marketing', subject: 'Ready for the next clean?' },
  subcontractor_week: { category: 'transactional', subject: 'Your week with CleanGuys' },
  client_day_summary: { category: 'transactional', subject: 'Your CleanGuys day in one email' },
  subcontractor_day_summary: { category: 'transactional', subject: 'Your CleanGuys day in one email' },
  subcontractor_terms_change: { category: 'transactional', subject: 'A change to your CleanGuys terms' },
  subcontractor_terms_cancelled: { category: 'transactional', subject: 'A CleanGuys terms change is off' },
  subcontractor_fee_change: { category: 'transactional', subject: 'The fee of your CleanGuys site changed' },
  subcontractor_pay_terms: { category: 'transactional', subject: 'Your CleanGuys pay terms' },
  subcontractor_sign_again: { category: 'transactional', subject: 'A new CleanGuys agreement to sign' },
  subcontractor_invite: { category: 'marketing', subject: 'Jobs for your crew' },
  staff_date_answered: { category: 'staff', subject: 'A client answered a new date' },
  client_request_received: { category: 'transactional', subject: 'We got your quote request' },
  client_game_code: { category: 'transactional', subject: 'Your CleanGuys prize code' },
  client_game_code_reminder: { category: 'marketing', subject: 'Your CleanGuys prize code ends soon' },
  staff_quote_request_new: { category: 'staff', subject: 'New quote request' },
  staff_request_waiting: { category: 'staff', subject: 'A request is waiting with no owner' },
  staff_site_alert: { category: 'staff', subject: 'CleanGuys site check is failing' },
  staff_site_recovered: { category: 'staff', subject: 'CleanGuys site is back' },
  staff_job_failed: { category: 'staff', subject: 'Scheduled task failed' },
  client_quote_ready: { category: 'transactional', subject: 'Your CleanGuys quote is ready' },
  client_job_scheduled: { category: 'transactional', subject: 'Your CleanGuys job is booked' },
  client_job_reminder: { category: 'transactional', subject: 'Your CleanGuys crew comes tomorrow' },
  client_job_en_route: { category: 'transactional', subject: 'Your CleanGuys crew is on the way' },
  client_job_started: { category: 'transactional', subject: 'Your CleanGuys crew has started' },
  client_job_completed: { category: 'transactional', subject: 'Your CleanGuys job is done' },
  client_invoice_ready: { category: 'transactional', subject: 'Your CleanGuys invoice' },
  client_invoice_paid: { category: 'transactional', subject: 'Payment received, thank you' },
  client_invoice_cancelled: { category: 'transactional', subject: 'Your CleanGuys invoice is cancelled' },
  client_card_on: { category: 'transactional', subject: 'Your card pays your repeat visits' },
  client_card_off: { category: 'transactional', subject: 'Your card is off' },
  crew_company_approved: { category: 'transactional', subject: 'Your company is active on CleanGuys' },
  client_quote_reminder: { category: 'transactional', subject: 'Your CleanGuys quote ends soon' },
  client_quote_expired: { category: 'transactional', subject: 'Your CleanGuys quote has ended' },
  client_quote_withdrawn: { category: 'transactional', subject: 'Your CleanGuys quote was withdrawn' },
  client_agreement_signed: { category: 'transactional', subject: 'Your CleanGuys service agreement is signed' },
  client_booking_confirmed: { category: 'transactional', subject: 'You are booked with CleanGuys' },
  client_etransfer_declined: { category: 'transactional', subject: 'Your e-Transfer did not work' },
  client_payment_corrected: { category: 'transactional', subject: 'We put a payment right' },
  client_payment_receipt: { category: 'transactional', subject: 'Your CleanGuys receipt' },
  client_payment_failed: { category: 'transactional', subject: 'Your card did not go through' },
  client_refund_issued: { category: 'transactional', subject: 'Your CleanGuys refund is on its way' },
  client_extra_charge: { category: 'transactional', subject: 'The price of your CleanGuys job changed' },
  client_change_received: { category: 'transactional', subject: 'We got your change request' },
  client_change_approved: { category: 'transactional', subject: 'Your change is approved' },
  client_change_declined: { category: 'transactional', subject: 'About your change request' },
  client_job_cancelled: { category: 'transactional', subject: 'Your CleanGuys job is cancelled' },
  client_job_cancelled_by_us: { category: 'transactional', subject: 'We had to cancel your CleanGuys job' },
  client_balance_overdue: { category: 'transactional', subject: 'Your CleanGuys invoice is past due' },
  client_balance_final: { category: 'transactional', subject: 'Second reminder: your CleanGuys invoice' },
  staff_quote_accepted: { category: 'staff', subject: 'A quote was accepted' },
  staff_quote_declined: { category: 'staff', subject: 'A quote was declined' },
  staff_quote_expired: { category: 'staff', subject: 'A quote expired' },
  staff_payment_received: { category: 'staff', subject: 'A payment came in' },
  staff_payment_failed: { category: 'staff', subject: 'A card did not go through' },
  card_payment_refused: { category: 'staff', subject: 'A customer cannot pay by card' },
  staff_approval_needed: { category: 'staff', subject: 'A refund waits for approval' },
  staff_change_request: { category: 'staff', subject: 'A client asks for a change' },
  staff_cancellation_received: { category: 'staff', subject: 'A client cancelled a job' },
  staff_digest_morning: { category: 'staff', subject: 'Your CleanGuys morning digest' },
  staff_digest_evening: { category: 'staff', subject: 'Your CleanGuys evening digest' },
  staff_digest_week: { category: 'staff', subject: 'Your CleanGuys week' },
  subcontractor_application_received: { category: 'transactional', subject: 'We got your CleanGuys subcontractor application' },
  subcontractor_onboarding: { category: 'transactional', subject: 'You are approved: set up your CleanGuys account' },
  subcontractor_step: { category: 'transactional', subject: 'Your next step to get job offers' },
  subcontractor_application_declined: { category: 'transactional', subject: 'About your CleanGuys subcontractor application' },
  subcontractor_document_approved: { category: 'transactional', subject: 'Your document is approved' },
  subcontractor_document_rejected: { category: 'transactional', subject: 'Your document needs another look' },
  subcontractor_document_due: { category: 'transactional', subject: 'Your document expires soon' },
  subcontractor_agreement_signed: { category: 'transactional', subject: 'Your CleanGuys subcontractor agreement is signed' },
  subcontractor_paused: { category: 'transactional', subject: 'Your CleanGuys job offers are paused' },
  subcontractor_resumed: { category: 'transactional', subject: 'Your CleanGuys job offers are back on' },
  subcontractor_job_offer: { category: 'transactional', subject: 'A new job offer' },
  subcontractor_job_assigned: { category: 'transactional', subject: 'A job is offered to you' },
  subcontractor_job_confirmed: { category: 'transactional', subject: 'The job is yours' },
  subcontractor_job_removed: { category: 'transactional', subject: 'A job was taken back' },
  subcontractor_client_problem: { category: 'transactional', subject: 'The client reports a problem' },
  subcontractor_issue_answered: { category: 'transactional', subject: 'Dispatch answered your report' },
  subcontractor_quality_flag: { category: 'transactional', subject: 'A quality concern on your CleanGuys work' },
  subcontractor_payout_approved: { category: 'transactional', subject: 'Payout approved' },
  subcontractor_payout_sent: { category: 'transactional', subject: 'Payout sent' },
  subcontractor_statement_ready: { category: 'transactional', subject: 'Your monthly statement' },
  subcontractor_site_live: { category: 'transactional', subject: 'Your partner site is live' },
  staff_ledger_statement: { category: 'staff', subject: 'The month in the books' },
  staff_expense_waiting: { category: 'staff', subject: 'An expense waits for Finance' },
  staff_receipts_due: { category: 'staff', subject: 'Send your receipts' },
  document_to_sign: { category: 'transactional', subject: 'Please sign a document' },
  document_reminder: { category: 'transactional', subject: 'Reminder: please sign a document' },
  document_signed: { category: 'transactional', subject: 'Your signed document' },
  document_withdrawn: { category: 'transactional', subject: 'A document was withdrawn' },
  staff_document_signed: { category: 'staff', subject: 'A document is signed' },
  staff_company_document_due: { category: 'staff', subject: 'A company document is due' },
  client_tip_thanks: { category: 'transactional', subject: 'Thanks for your tip' },
  client_chat_reply: { category: 'transactional', subject: 'A reply to your chat with CleanGuys' },
  client_lead_reply: { category: 'transactional', subject: 'Your message to CleanGuys' },
  client_review_request: { category: 'transactional', subject: 'How did we do?' },
  client_birthday_code: { category: 'marketing', subject: 'Happy birthday from CleanGuys' },
  client_gift_card: { category: 'transactional', subject: 'A CleanGuys gift card for you' },
  client_gift_card_bought: { category: 'transactional', subject: 'Your CleanGuys gift card order' },
  client_referral_earned: { category: 'transactional', subject: 'Thank you for sending a friend' },
  client_season_reminder: { category: 'marketing', subject: 'Time for a yearly service' },
  holiday_greeting: { category: 'marketing', subject: 'A holiday greeting from CleanGuys' },
  client_problem_received: { category: 'transactional', subject: 'We got your report' },
  client_problem_answered: { category: 'transactional', subject: 'Our answer to your report' },
  subcontractor_tip: { category: 'transactional', subject: 'A tip for your crew' },
  staff_calendar_conflict: { category: 'staff', subject: 'A calendar clash' },
  staff_job_not_ready: { category: 'staff', subject: 'A job is near its start and not ready' },
  staff_job_late: { category: 'staff', subject: 'A crew has not started' },
  staff_job_here: { category: 'staff', subject: 'Somebody is at the door' },
  staff_recurring_changed: { category: 'staff', subject: 'A client changed repeat visits' },
  subcontractor_job_moved: { category: 'transactional', subject: 'A job moved' },
  subcontractor_step_changed: { category: 'transactional', subject: 'A job step was changed' },
  subcontractor_photos_missing: { category: 'transactional', subject: 'Photos missing on a job' },
  subcontractor_job_cancelled: { category: 'transactional', subject: 'A job was cancelled' },
  client_recurring_set: { category: 'transactional', subject: 'Your repeat visits are set' },
  subcontractor_site_paused: { category: 'transactional', subject: 'Your partner site was paused' },
  subcontractor_domain_on: { category: 'transactional', subject: 'Your own domain is on' },
  subcontractor_domain_payment_failed: { category: 'transactional', subject: 'Your own domain payment failed' },
  subcontractor_domain_ending: { category: 'transactional', subject: 'Your own domain ends soon' },
  subcontractor_domain_ended: { category: 'transactional', subject: 'Your site is back on its free address' },
  subcontractor_plan_on: { category: 'transactional', subject: 'Pro is on for your site' },
  subcontractor_plan_receipt: { category: 'transactional', subject: 'Pro renewed: your receipt' },
  subcontractor_plan_payment_failed: { category: 'transactional', subject: 'Your Pro payment did not go through' },
  subcontractor_plan_ending: { category: 'transactional', subject: 'Pro ends soon' },
  subcontractor_plan_ended: { category: 'transactional', subject: 'Your site is on the free plan' },
  subcontractor_new_lead: { category: 'transactional', subject: 'New request from your site' },
  subcontractor_site_booking: { category: 'transactional', subject: 'Booked from your site' },
  staff_subcontractor_application: { category: 'staff', subject: 'New subcontractor application' },
  staff_subcontractor_document: { category: 'staff', subject: 'A subcontractor document' },
  staff_offer_accepted: { category: 'staff', subject: 'A subcontractor took a job' },
  staff_offer_unfilled: { category: 'staff', subject: 'No subcontractor took a job' },
  staff_job_issue: { category: 'staff', subject: 'A subcontractor reports a problem' },
  staff_job_done: { category: 'staff', subject: 'A subcontractor finished a job' },
  staff_payout_approval: { category: 'staff', subject: 'A payout to approve' },
  staff_quality_flag: { category: 'staff', subject: 'A quality flag' },
  staff_texts_not_sending: { category: 'staff', subject: 'Texts are not sending' },
  staff_suspended: { category: 'staff', subject: 'You no longer have access to the CleanGuys portal' },
  staff_inactive_warning: { category: 'staff', subject: 'Your CleanGuys portal access ends soon' },
  staff_member_suspended: { category: 'staff', subject: 'A staff member was suspended' },
  staff_restore_requested: { category: 'staff', subject: 'A staff member asks for access back' },
  staff_access_restored: { category: 'staff', subject: 'Your CleanGuys portal access is back' },
  staff_academy_nudge: { category: 'staff', subject: 'Your CleanGuys academy is waiting' },
  staff_social_plan_ready: { category: 'staff', subject: 'The social plan is ready to approve' },
  staff_dispute_opened: { category: 'staff', subject: 'A dispute was opened' },
  staff_dispute_due: { category: 'staff', subject: 'A dispute answer is due' },
  staff_fee_evidence: { category: 'staff', subject: 'A fee waits for its evidence' },
  staff_damage_claim: { category: 'staff', subject: 'A damage claim to decide' },
  referral_partner_invite: { category: 'transactional', subject: 'Your CleanGuys referral link' },
  referral_partner_earned: { category: 'transactional', subject: 'You earned a CleanGuys referral commission' },
  crew_finder_invite: { category: 'transactional', subject: 'Your CleanGuys crew company page' },
  crew_finder_earned: { category: 'transactional', subject: 'A crew company you sent is active' },
  staff_crew_lead_new: { category: 'staff', subject: 'A finder handed over a crew company' },
  staff_lead_open: { category: 'staff', subject: 'A lead is open to you' },
  subcontractor_referral_invite: { category: 'transactional', subject: 'Your CleanGuys subcontractor application, filled in' },
  subcontractor_damage_claim: { category: 'transactional', subject: 'A damage claim on your CleanGuys job' },
  subcontractor_fix_details: { category: 'transactional', subject: 'Details to fix on your CleanGuys company record' },
  client_fix_details: { category: 'transactional', subject: 'Details to check before your CleanGuys job' },
  client_call_invite: { category: 'transactional', subject: 'Book a call with CleanGuys' },
  client_call_booked: { category: 'transactional', subject: 'Your call with CleanGuys is booked' },
  client_call_moved: { category: 'transactional', subject: 'Your call with CleanGuys moved' },
  client_call_cancelled: { category: 'transactional', subject: 'Your call with CleanGuys is cancelled' },
  client_call_reminder: { category: 'transactional', subject: 'We call you soon' },
  subcontractor_call_invite: { category: 'transactional', subject: 'Book a call with CleanGuys' },
  subcontractor_call_booked: { category: 'transactional', subject: 'Your call with CleanGuys is booked' },
  subcontractor_call_moved: { category: 'transactional', subject: 'Your call with CleanGuys moved' },
  subcontractor_call_cancelled: { category: 'transactional', subject: 'Your call with CleanGuys is cancelled' },
  subcontractor_call_reminder: { category: 'transactional', subject: 'We call you soon' },
  staff_call_booked: { category: 'staff', subject: 'A call was booked with you' },
  staff_call_moved: { category: 'staff', subject: 'A call of yours moved' },
  staff_call_cancelled: { category: 'staff', subject: 'A call of yours is cancelled' },
  staff_call_reminder: { category: 'staff', subject: 'A call of yours is soon' },
  staff_job_calendar: { category: 'staff', subject: 'A job for your calendar' },
  admin_digest: { category: 'staff', subject: 'Your CleanGuys daily summary' }
});

type Vars = Record<string, unknown>;
const s = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : fallback);
/** The full stop after a time: "11:00 a.m." already ends in one. */
const stop = (v: unknown): string => (s(v).endsWith('.') ? '' : '.');
// words somebody typed read as a sentence; "1 day", "2 days"; the window in a row reads "10:00 a.m. to 12:00 p.m."; "gutter-cleaning" is a code, not a name (almash REQ-156)
const sentence = (v: unknown): string => (s(v) ? `${s(v)}${/[.!?]$/.test(s(v)) ? '' : '.'}` : '');
const days = (v: unknown, fallback = '') => `${s(v, fallback)} ${s(v, fallback) === '1' ? 'day' : 'days'}`;
const fromTo = (v: unknown): string => s(v).replace(' and ', ' to ');
const names = (v: unknown): string => s(v).split(/,\s*/).filter(Boolean).map((x) => (/^[a-z0-9-]+$/.test(x) ? x.charAt(0).toUpperCase() + x.slice(1).replace(/-/g, ' ') : x)).join(', ');
/** "Prefer to talk?" with the private link to book a call. Nothing while nobody takes calls (0257). */
const callLine = (v: Vars, b: Brand) => (s(v.call_url) ? { html: p(`Prefer to talk? <a href="${esc(safeUrl(v.call_url, b))}">Book a call</a> and we call you at a time you choose.`), text: `\n\nPrefer to talk? Book a call and we call you at a time you choose: ${safeUrl(v.call_url, b)}` } : { html: '', text: '' });
const withCall = (m: Part, v: Vars, b: Brand): Part => ({ ...m, bodyHtml: m.bodyHtml + callLine(v, b).html, bodyText: m.bodyText + callLine(v, b).text });
const hello = (v: Vars) => (s(v.first_name) ? `Hi ${esc(s(v.first_name))},` : 'Hi,');
const helloText = (v: Vars) => (s(v.first_name) ? `Hi ${s(v.first_name)},` : 'Hi,');

type Template = (v: Vars, b: Brand) => Part;
export const TEMPLATES: Record<string, Template> = {
  account_sign_in_link: (v, b) => {
    const url = safeUrl(v.link, b);
    return { kind: 'account', subject: 'Your CleanGuys sign-in link', preheader: 'One tap to sign in. The link works once.', heading: 'Sign in to CleanGuys',
      bodyHtml: p(hello(v)) + p('Use the button to sign in. The link works once and stays valid for 15 minutes.') + button('Sign in', url) + p('If you did not ask for this, you can ignore this email.'),
      bodyText: `${helloText(v)}\n\nSign in to CleanGuys. The link works once and stays valid for 15 minutes:\n${url}\n\nIf you did not ask for this, you can ignore this email.` };
  },
  account_merged: (v, b) => {
    const undone = v.undone === true, kept = s(v.kept), other = s(v.other);
    const what = undone ? `We took back the merge of your two accounts, ${kept} and ${other}. Each address opens its own account again, with its own jobs, quotes and invoices.`
      : `Your two accounts, ${kept} and ${other}, are now one. Every job, quote, invoice and payment is there. You can sign in with either address, and our emails go to ${kept}.`;
    const wrong = `If one of these addresses is not yours, reply to this email or call us at once${undone ? '' : ', and we take it back'}.`;
    return { kind: 'account', subject: undone ? 'Your CleanGuys accounts are separate again' : 'Your CleanGuys accounts are now one', preheader: undone ? 'Each address opens its own account again' : 'Everything is in one account', heading: undone ? 'Two accounts again' : 'One account now',
      bodyHtml: p(hello(v)) + p(esc(what)) + p(esc(wrong)) + button('Open your account', safeUrl('/account', b)), bodyText: `${helloText(v)}\n\n${what}\n\n${wrong}\n${b.origin}/account` };
  },
  account_security_notice: (v, b) => {
    const what = s(v.change, 'Your sign-in details changed');
    const signIn = v.sign_in === true, page = s(v.url).startsWith('/') ? s(v.url) : '/account/settings';
    return { kind: 'account', subject: signIn ? 'New sign-in to your CleanGuys account' : 'A change to your CleanGuys account', preheader: what, heading: signIn ? 'A new sign-in' : 'Your account was changed',
      bodyHtml: p(hello(v)) + p(`${esc(what)}.`) + p(`If this was you, there is nothing to do. If it was not, reply to this email or call us at once so we can secure your account.`) + button('Review your account', safeUrl(page, b)),
      bodyText: `${helloText(v)}\n\n${what}.\n\nIf this was you, there is nothing to do. If it was not, reply to this email or call us at once so we can secure your account.\n${b.origin}${page}` };
  },
  client_account_created: (v, b) => ({ kind: 'client', subject: 'Welcome to CleanGuys', preheader: 'Your account is ready. See your requests and jobs in one place.', heading: 'Your account is ready',
    bodyHtml: p(hello(v)) + p('Welcome to CleanGuys. Your account keeps your quote requests, booked jobs, photos and invoices in one place.') + button('Open your account', safeUrl('/account', b)) + p('Need a quote for another service? Ask from your account in under a minute.'),
    bodyText: `${helloText(v)}\n\nWelcome to CleanGuys. Your account keeps your quote requests, booked jobs, photos and invoices in one place.\n${b.origin}/account\n\nNeed a quote for another service? Ask from your account in under a minute.` }),
  client_continue_request: (v, b) => simple({ kind: 'client', v, b, subject: 'Finish your CleanGuys quote request', preheader: 'You started a request on our website. It takes about a minute to finish.', heading: 'Shall we finish it?',
    lines: [`You started a request on our website${s(v.service) ? ` for ${s(v.service)}` : ''} and it did not reach us. It takes about a minute to send, and your quote comes within one business day.`],
    cta: ['Finish my request', v.link ?? '/quote'], after: ['Prefer to talk, or was something unclear? Reply to this email and we will help.', 'Changed your mind? There is nothing to do.'] }),
  client_request_received: (v, b) => {
    const url = safeUrl(v.request_url, b);
    const out = v.in_service_area === false;
    const label = / and /.test(s(v.service)) ? 'Services' : 'Service';
    // a partner's client has no request page, so photos go by reply there
    const more = s(v.request_url) ? 'Have photos to add? Add them on your request page, or reply to this email.' : 'Have photos or details to add? Reply to this email and we will attach them to your request.';
    const next = out
      ? 'Your address looks to be outside the area our crews cover today. We saved your request and will contact you if we can help.'
      : 'A member of our team reviews every request. You will get your quote by email within one business day.';
    return { kind: 'client', subject: `We got your quote request ${s(v.number)}`, preheader: out ? 'Saved. Your address is outside our area today.' : 'Your quote is on its way within one business day.', heading: 'We got your request',
      bodyHtml: p(hello(v)) + p(`Thanks for asking CleanGuys for a quote.`) + facts([['Request', s(v.number)], [label, s(v.service)], ...(s(v.area) ? [['Area', s(v.area)] as [string, string]] : [])]) + p(esc(next)) + (s(v.request_url) ? button('See your request', url) : '') + callLine(v, b).html + p(more),
      bodyText: `${helloText(v)}\n\nThanks for asking CleanGuys for a quote.\n\nRequest: ${s(v.number)}\n${label}: ${s(v.service)}${s(v.area) ? `\nArea: ${s(v.area)}` : ''}\n\n${next}${s(v.request_url) ? `\n\nSee your request: ${url}` : ''}${callLine(v, b).text}\n\n${more}` };
  },
  client_game_code: (v, b) => {
    const url = safeUrl(v.quote_url ?? '/quote', b);
    return { kind: 'client', subject: 'Your CleanGuys prize code', preheader: `${s(v.prize)} your first clean. Good until ${s(v.expires)}.`, heading: `You won ${s(v.prize)}`,
      bodyHtml: p(hello(v)) + p(`Here is your prize code. It takes ${esc(s(v.prize))} your first CleanGuys job.`) + facts([['Code', s(v.code)], ['Prize', s(v.prize)], ['Good until', s(v.expires)]]) + button('Get my quote', url) + p('Give the code when you ask for your quote, or quote it on the phone. One code per person, on your first job in our service area.'),
      bodyText: `${helloText(v)}\n\nHere is your prize code. It takes ${s(v.prize)} your first CleanGuys job.\n\nCode: ${s(v.code)}\nPrize: ${s(v.prize)}\nGood until: ${s(v.expires)}\n\nGet my quote: ${url}\n\nGive the code when you ask for your quote, or quote it on the phone. One code per person, on your first job in our service area.` };
  },
  client_game_code_reminder: (v, b) => {
    const url = safeUrl(v.quote_url ?? '/quote', b);
    return { kind: 'client', subject: 'Your CleanGuys prize code ends soon', preheader: `Your ${s(v.prize)} code is good until ${s(v.expires)}.`, heading: 'Your prize code ends soon',
      bodyHtml: p(hello(v)) + p(`Your code for ${esc(s(v.prize))} your first clean is good until ${esc(s(v.expires))}. Ask for your quote before then and we take it off.`) + facts([['Code', s(v.code)], ['Good until', s(v.expires)]]) + button('Use my code', url),
      bodyText: `${helloText(v)}\n\nYour code for ${s(v.prize)} your first clean is good until ${s(v.expires)}. Ask for your quote before then and we take it off.\n\nCode: ${s(v.code)}\nGood until: ${s(v.expires)}\n\nUse my code: ${url}` };
  },
  staff_quote_request_new: (v, b) => {
    const url = safeUrl(v.url ?? '/staff/leads', b);
    // a set price went out by itself (0210): nothing to price and nobody to call
    const todo = v.priced === true ? 'The client has the quote and picks the day and signs by themselves. You have nothing to price.' : 'Take it in the staff portal and reply within the hour.';
    return { kind: 'staff', subject: s(v.title, 'New quote request'), preheader: v.priced === true ? todo : 'Open it and take it. First reply within the hour.', heading: s(v.title, 'New quote request'),
      bodyHtml: (s(v.number) ? facts([['Request', s(v.number)], ['Service', s(v.service)], ['Area', s(v.area, v.in_service_area === false ? 'Outside the service area' : 'Not given')]]) : '') + p(todo) + button('Open the lead', url),
      bodyText: `${s(v.number) ? `Request: ${s(v.number)}\nService: ${s(v.service)}\nArea: ${s(v.area, v.in_service_area === false ? 'Outside the service area' : 'Not given')}\n\n` : ''}${todo}\n\nOpen the lead: ${url}` };
  },
  staff_request_waiting: (v, b) => {
    const url = safeUrl(v.url ?? '/staff/leads', b);
    return { kind: 'staff', subject: 'A request is waiting with no owner', preheader: 'Nobody has taken it yet. Open it now.', heading: 'A request is waiting',
      bodyHtml: p('A new request has had no owner since it came in. Take it now so the client hears from us today.') + button('Open the lead', url),
      bodyText: `A new request has had no owner since it came in. Take it now so the client hears from us today:\n${url}` };
  },
  staff_site_alert: (v, b) => ({ kind: 'staff', subject: 'CleanGuys site check is failing', preheader: 'Two checks in a row failed.', heading: 'The site check is failing',
    bodyHtml: p('Two site checks in a row failed.') + (s(v.detail) ? facts([['What failed', s(v.detail)]]) : '') + button('Open the logs', safeUrl(v.url ?? '/admin/logs', b)),
    bodyText: `Two site checks in a row failed.${s(v.detail) ? `\nWhat failed: ${s(v.detail)}` : ''}\n${safeUrl(v.url ?? '/admin/logs', b)}` }),
  staff_site_recovered: (v, b) => ({ kind: 'staff', subject: 'CleanGuys site is back', preheader: 'The site check passes again.', heading: 'The site is back',
    bodyHtml: p('The site check passes again. Nothing more to do.') + button('Open the logs', safeUrl(v.url ?? '/admin/logs', b)),
    bodyText: `The site check passes again. Nothing more to do.\n${safeUrl(v.url ?? '/admin/logs', b)}` }),
  staff_job_failed: (v, b) => ({ kind: 'staff', subject: `Scheduled task failed: ${s(v.job, 'task')}`, preheader: 'It failed three times in a row.', heading: 'A scheduled task keeps failing',
    bodyHtml: facts([['Task', s(v.job, 'task')], ['Failed', 'Three times in a row']]) + p('Open the logs to see the last runs.') + button('Open the logs', safeUrl(v.url ?? '/admin/logs', b)),
    bodyText: `Task: ${s(v.job, 'task')}\nFailed: three times in a row\n\nOpen the logs to see the last runs:\n${safeUrl(v.url ?? '/admin/logs', b)}` }),
  client_quote_ready: (v, b) => {
    // a changed quote says what it was, and the message staff typed is always in the email
    const was = s(v.was) !== s(v.amount) ? s(v.was) : ''; const changed = s(v.was) !== ''; const note = s(v.note);
    const lead = changed ? (was ? `We changed your quote. It was ${was} and is now ${s(v.amount)}. The link below shows the new version, and the old one no longer counts.` : 'We changed your quote. The total stays the same. The link below shows the new version.') : 'Thanks for waiting. Here is your quote.';
    const rows: Array<[string, string]> = [...(s(v.number) ? [['Quote', s(v.number)] as [string, string]] : []), ['Service', s(v.service, 'Exterior cleaning')], ['Total with HST', s(v.amount)], ...(s(v.deposit) ? [['Deposit to book', s(v.deposit)] as [string, string]] : []), ...(s(v.valid_until) ? [['Good until', s(v.valid_until)] as [string, string]] : [])];
    return { kind: 'client', subject: changed ? 'Your CleanGuys quote has changed' : 'Your CleanGuys quote is ready', preheader: `${s(v.amount)} for ${s(v.service, 'your job')}. Book it from your account.`, heading: changed ? 'Your quote has changed' : 'Your quote is ready',
      bodyHtml: p(hello(v)) + p(lead) + (note ? p(esc(note).replace(/\n/g, '<br />')) : '') + facts(rows) + button('See and book your quote', safeUrl(v.quote_url ?? '/account', b)) + p('Pick your date, sign online and you are booked. Questions about the price or the date? Reply to this email and we will help.'),
      bodyText: `${helloText(v)}\n\n${lead}\n${note ? `\n${note}\n\n` : ''}${rows.map(([k, x]) => `${k}: ${x}`).join('\n')}\n\nSee and book it: ${safeUrl(v.quote_url ?? '/account', b)}\n\nPick your date, sign online and you are booked. Questions about the price or the date? Reply to this email and we will help.` };
  },
  client_job_scheduled: (v, b) => {
    if (v.redo === true || v.redo === 'true') return simple({ kind: 'client', v, b, subject: 'We are coming back to make it right', preheader: `${s(v.date, 'The date follows')}. There is nothing to pay.`, heading: 'We are coming back',
      lines: ['We are coming back to put your job right. There is nothing to pay for this visit.'], rows: rowsOf([['Date', v.date], ['Arrival window', fromTo(v.window)], ['Visit', v.job_number]]), cta: ['See the visit', '/account'], after: ['Does the day not work? Reply to this email and we will find another.'] });
    const rows: Array<[string, string]> = [['Job', s(v.job_number)], ['Service', s(v.service, 'Exterior cleaning')], ['Date', s(v.date, 'We will confirm the date')], ...(s(v.window) ? [['Arrival window', fromTo(v.window)] as [string, string]] : [])];
    return { kind: 'client', subject: 'Your CleanGuys job is booked', preheader: s(v.date) ? `Your crew comes on ${s(v.date)}.` : 'A crew is assigned to your job.', heading: 'Your job is booked',
      bodyHtml: p(hello(v)) + p('A CleanGuys crew is assigned to your job.') + facts(rows) + p('Please leave gates unlocked and move cars, furniture and planters away from the areas we clean.') + button('See your job', safeUrl('/account/jobs', b)) + (s(v.ics_url) && !s(v.invite) ? p(`<a href="${esc(safeUrl(v.ics_url, b))}">Add it to your calendar</a>`) : ''),
      bodyText: `${helloText(v)}\n\nA CleanGuys crew is assigned to your job.\n${rows.map(([k, x]) => `${k}: ${x}`).join('\n')}\n\nPlease leave gates unlocked and move cars, furniture and planters away from the areas we clean.\n${b.origin}/account/jobs${s(v.ics_url) && !s(v.invite) ? `\n\nAdd it to your calendar: ${safeUrl(v.ics_url, b)}` : ''}` };
  },
  client_job_reminder: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys crew comes tomorrow', preheader: `${s(v.date, 'Tomorrow')}${s(v.window) ? `, ${s(v.window)}` : ''}${stop(v.window)}`, heading: 'See you tomorrow',
    lines: [`Your CleanGuys crew comes tomorrow${s(v.date) ? `, ${s(v.date)}` : ''}${s(v.window) ? `, between ${s(v.window)}` : ''}${stop(v.window)}`], rows: visitRows(v),
    cta: ['See your job', '/account/jobs'], after: ['Please leave gates unlocked and clear the areas we clean. You do not need to be home.', 'Need to change the date? Reply to this email today.'] }),
  client_job_today: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys crew comes today', preheader: `${s(v.window) ? `Between ${s(v.window)}` : 'Today'}${stop(v.window)}`, heading: 'See you today',
    lines: [`Your CleanGuys crew comes today${s(v.window) ? `, between ${s(v.window)}` : ''}${stop(v.window)}`], rows: visitRows(v),
    cta: ['Follow your job', '/account/jobs'], after: ['Please leave gates unlocked and move cars and furniture away from the areas we clean. We email you when the crew is on the way.'] }),
  client_job_en_route: (v, b) => ({ kind: 'client', subject: 'Your CleanGuys crew is on the way', preheader: `Job ${s(v.job_number)}: the crew is heading to you now.`, heading: 'Your crew is on the way',
    bodyHtml: p(hello(v)) + p(`The crew for job ${esc(s(v.job_number))} is on the way to you now.`) + button('Follow your job', safeUrl('/account/jobs', b)),
    bodyText: `${helloText(v)}\n\nThe crew for job ${s(v.job_number)} is on the way to you now.\n${b.origin}/account/jobs` }),
  client_job_started: (v, b) => ({ kind: 'client', subject: 'Your CleanGuys crew has started', preheader: `Job ${s(v.job_number)} is under way.`, heading: 'Work has started',
    bodyHtml: p(hello(v)) + p(`The crew has arrived and started job ${esc(s(v.job_number))}. We will email you when it is done, with the photos.`) + button('Follow your job', safeUrl('/account/jobs', b)),
    bodyText: `${helloText(v)}\n\nThe crew has arrived and started job ${s(v.job_number)}. We will email you when it is done, with the photos.\n${b.origin}/account/jobs` }),
  client_job_completed: (v, b) => ({ kind: 'client', subject: 'Your CleanGuys job is done', preheader: `Job ${s(v.job_number)} is finished. Tell us how we did.`, heading: 'All done',
    bodyHtml: p(hello(v)) + p(`Job ${esc(s(v.job_number))} is finished. The before and after photos are in your account.`) + button('See the photos', safeUrl('/account/jobs', b)) + (s(v.tip_url) ? p(`Happy with the work? <a href="${esc(safeUrl(v.tip_url, b))}">Add a tip for your crew</a>.`) : '') + p('How did we do? Reply with a line or two: every review helps a neighbour choose. If anything was missed, reply and we will make it right.'),
    bodyText: `${helloText(v)}\n\nJob ${s(v.job_number)} is finished. The before and after photos are in your account:\n${b.origin}/account/jobs${s(v.tip_url) ? `\n\nAdd a tip for your crew: ${safeUrl(v.tip_url, b)}` : ''}\n\nHow did we do? Reply with a line or two: every review helps a neighbour choose. If anything was missed, reply and we will make it right.` }),
  client_invoice_ready: (v, b) => {
    const rows: Array<[string, string]> = [...(s(v.number) ? [['Invoice', s(v.number)] as [string, string]] : []), ...(s(v.what) ? [['For', s(v.what)] as [string, string]] : []), ['Amount', s(v.amount)], ...(s(v.job_number) ? [['Job', s(v.job_number)] as [string, string]] : []), ...(s(v.due) ? [['Due', s(v.due)] as [string, string]] : [])];
    // the saved card pays it on the due day (0266): said before the button, so nobody pays twice
    const auto = s(v.auto), note = s(v.note), label = auto ? 'See your invoice' : 'Pay your invoice', url = safeUrl(v.pay_url ?? '/account/history', b);
    return { kind: 'client', subject: 'Your CleanGuys invoice', preheader: `${s(v.amount)}${s(v.due) ? `, due ${s(v.due)}` : ''}. ${auto ? 'Your saved card pays it.' : 'Pay it from your account.'}`, heading: 'Your invoice',
      bodyHtml: p(hello(v)) + p('Thanks for choosing CleanGuys. Here is your invoice.') + facts(rows) + (note ? p(esc(note).replace(/\n/g, '<br />')) : '') + (auto ? p(esc(auto)) : '') + button(label, url) + p('Questions about it? Reply to this email.'),
      bodyText: `${helloText(v)}\n\nThanks for choosing CleanGuys. Here is your invoice.\n${rows.map(([k, x]) => `${k}: ${x}`).join('\n')}${note ? `\n\n${note}` : ''}${auto ? `\n\n${auto}` : ''}\n\n${auto ? 'See it' : 'Pay it'}: ${url}\n\nQuestions about it? Reply to this email.` };
  },
  crew_company_approved: (v, b) => ({ kind: 'client', subject: 'Your company is active on CleanGuys', preheader: 'Job offers in your area now reach you in the subcontractor portal.', heading: 'Welcome to the CleanGuys subcontractors',
    bodyHtml: p(hello(v)) + p(`${esc(s(v.name, 'Your company'))} is active. Jobs for your services in your areas are offered to you in the subcontractor portal, with the date, the area and your payout. Accept the ones you want.`) + button('Open the subcontractor portal', safeUrl(v.url ?? '/subcontractor', b)),
    bodyText: `${helloText(v)}\n\n${s(v.name, 'Your company')} is active. Jobs for your services in your areas are offered to you in the subcontractor portal, with the date, the area and your payout. Accept the ones you want.\n${safeUrl(v.url ?? '/subcontractor', b)}` }),
  client_invoice_paid: (v, b) => ({ kind: 'client', subject: 'Payment received, thank you', preheader: `${s(v.amount)} received${s(v.job_number) ? ` for job ${s(v.job_number)}` : s(v.number) ? ` for invoice ${s(v.number)}` : ''}.`, heading: 'Payment received',
    bodyHtml: p(hello(v)) + p('Thank you. We received your payment.') + facts([['Amount', s(v.amount)], ...(s(v.job_number) ? [['Job', s(v.job_number)] as [string, string]] : s(v.number) ? [['Invoice', s(v.number)] as [string, string]] : []), ['Paid', s(v.paid_on, 'Today')]]) + button('See your invoices', safeUrl('/account/history', b)),
    bodyText: `${helloText(v)}\n\nThank you. We received your payment of ${s(v.amount)}${s(v.job_number) ? ` for job ${s(v.job_number)}` : s(v.number) ? ` for invoice ${s(v.number)}` : ''}.\n${b.origin}/account/history` }),
};

// R2 (0032, 0033): quotes, bookings, payments, changes and the digest. One shape for most of them: a greeting,
// a few lines, the facts, a button. Text and HTML say the same thing.
type Row = [string, string];
const rowsOf = (list: Array<[string, unknown]>): Row[] => list.filter(([, x]) => s(x)).map(([k, x]) => [k, s(x).replace(/^\$-/, '-$')]);
/** Who comes, and where. */
const visitRows = (v: Vars): Row[] => rowsOf([['Job', v.job_number], ['Service', v.service], ['Crew', v.crew], ['Address', v.address]]);
function simple(o: { kind: Part['kind']; subject: string; preheader: string; heading: string; v: Vars; b: Brand; lines: string[]; rows?: Row[]; cta?: [string, unknown]; after?: string[]; greet?: boolean }): Part {
  const url = o.cta ? safeUrl(o.cta[1], o.b) : '';
  const greet = o.greet === false ? [] : [hello(o.v)];
  const greetText = o.greet === false ? [] : [helloText(o.v)];
  return { kind: o.kind, subject: o.subject, preheader: o.preheader, heading: o.heading,
    bodyHtml: [...greet, ...o.lines.map(esc)].map(p).join('') + (o.rows?.length ? facts(o.rows) : '') + (o.cta ? button(o.cta[0], url) : '') + (o.after ?? []).map((x) => p(esc(x))).join(''),
    bodyText: [...greetText, ...o.lines, ...(o.rows?.length ? [o.rows.map(([k, x]) => `${k}: ${x}`).join('\n')] : []), ...(o.cta ? [`${o.cta[0]}: ${url}`] : []), ...(o.after ?? [])].join('\n\n') };
}
/** A document to sign (0180): the words come from the kit; url is the whole address, made by the server. */
const signMail = (code: SignMailCode): Template => (v, b) => {
  const m = signMailWords(code, Object.fromEntries(['name', 'number', 'title', 'due_on', 'note', 'url'].map((k) => [k, s(v[k])])));
  return simple({ kind: code === 'staff_document_signed' ? 'staff' : 'client', v, b, greet: false, subject: m.subject, preheader: m.preheader, heading: m.heading, lines: m.paragraphs, rows: m.rows, cta: m.button ? [m.button.label, m.button.url] : undefined, after: m.note ? [m.note] : [] });
};
/** What was put right about a recorded payment, by what Finance did. */
function putRight(v: Vars, of: string): string {
  if (s(v.kind) === 'amount') return `We had written down ${s(v.amount)} on ${of}. The right amount is ${s(v.new_amount)}, and that is what it says now.`;
  if (s(v.kind) === 'move') return `We had written down a payment of ${s(v.amount)} on ${of} that belongs somewhere else. We moved it there.`;
  if (s(v.kind) === 'gave_back') return `We gave you back the ${s(v.amount)} you paid on ${of}. Not there yet? Reply to this email and we look at it right away.`;
  if (s(v.kind) === 'split') return `We had written down ${s(v.amount)} on ${of}, but part of it belongs somewhere else. ${s(v.new_amount)} stays on ${of}, and we moved the rest.`;
  return `We had written down a payment of ${s(v.amount)} on ${of}, but that money did not come in. We took it off.`;
}
const gift = (v: Vars) => v.gift === true || v.gift === 'true';
/** How money went back that no card company sent; empty for a card or a gift card. */
const backByHand = (v: Vars): string => ({ cash: 'in cash', etransfer: 'by e-Transfer', cheque: 'by cheque', bank: 'by bank transfer', other: 'by hand' } as Record<string, string>)[s(v.method)] ?? '';
const changeWhat = (v: Vars) => (s(v.kind) === 'add_hours' ? `${s(v.hours, 'More')} added hours` : `a new date${s(v.date) ? ` (${s(v.date)})` : ''}`);
/** The rows of a digest or the lines of a day, made by the database: label and value, or title and page. */
const listOf = (x: unknown): Array<Record<string, unknown>> => (Array.isArray(x) ? x.filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null) : []);
const pairs = (x: unknown): Row[] => listOf(x).map((r) => [s(r.label), s(r.value, '0')] as Row);
/** An evening or weekly digest: what was done, then what waits. */
const digest = (o: { v: Vars; b: Brand; subject: string; preheader: string; heading: string; line: string; none: string; waits: string }): Part => {
  const did = pairs(o.v.did), waits = pairs(o.v.waits), m = simple({ kind: 'staff', v: o.v, b: o.b, greet: false, subject: o.subject, preheader: o.preheader, heading: o.heading, lines: [did.length ? o.line : o.none], rows: did });
  const url = safeUrl('/staff', o.b), last = `You can switch this digest off on your alerts page.`;
  return { ...m, bodyHtml: m.bodyHtml + (waits.length ? p(esc(o.waits)) + facts(waits) : p('Nothing waits for you.')) + button('Open the staff portal', url) + p(esc(last)),
    bodyText: [m.bodyText, waits.length ? `${o.waits}\n${waits.map(([k, x]) => `${k}: ${x}`).join('\n')}` : 'Nothing waits for you.', `Open the staff portal: ${url}`, last].join('\n\n') };
};
/** One email a day (0240): every notice of the kinds the reader set to that, each with its page. */
const daySummary = (v: Vars, b: Brand, home: string): Part => {
  const lines = listOf(v.lines), n = lines.length, url = (r: Record<string, unknown>) => safeUrl(r.url || home, b);
  const m = simple({ kind: 'client', v, b, greet: false, subject: n === 1 ? 'Your CleanGuys day: 1 update' : n ? `Your CleanGuys day: ${n} updates` : 'Your CleanGuys day in one email', preheader: n ? s(lines[0]!.title) : 'Everything new today.', heading: 'Your day in one email', lines: ['You asked for one email a day. Here is everything new.'] });
  return { ...m, bodyHtml: m.bodyHtml + lines.map((r) => p(`<a href="${esc(url(r))}" style="color:${THEME.tealDark};">${esc(s(r.title))}</a>`)).join(''), bodyText: [m.bodyText, ...lines.map((r) => `${s(r.title)}: ${url(r)}`)].join('\n\n') };
};

const DIGEST: Record<string, Array<[string, string]>> = {
  admin: [['todos', 'Open To-dos'], ['new_leads', 'New leads'], ['quotes_ending', 'Quotes ending in 2 days'], ['unscheduled', 'Jobs to schedule'], ['jobs_today', 'Jobs today'], ['refunds', 'Refunds to approve'], ['overdue', 'Invoices past due']],
  sales: [['todos', 'Your open To-dos'], ['new_leads', 'New leads'], ['quotes_open', 'Quotes waiting for a yes'], ['quotes_ending', 'Quotes ending in 2 days']],
  dispatch: [['todos', 'Your open To-dos'], ['unscheduled', 'Jobs to schedule'], ['jobs_today', 'Jobs today'], ['changes', 'Change requests waiting']],
  finance: [['todos', 'Your open To-dos'], ['refunds', 'Refunds to approve'], ['overdue', 'Invoices past due']]
};

Object.assign(TEMPLATES, {
  client_quote_reminder: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys quote ends soon', preheader: `Your quote ${s(v.number)} is open until ${s(v.valid_until)}.`, heading: 'Your quote ends soon',
    lines: [`Your quote for ${s(v.service, 'your job')} is open until ${s(v.valid_until, 'soon')}. Book it before then to keep the price and your spot in our calendar.`],
    rows: rowsOf([['Quote', v.number], ['Total with HST', v.amount]]), cta: ['See and book your quote', v.quote_url ?? '/account'], after: ['Want to change something first? Reply to this email and we will adjust it.'] }),
  client_message_received: (v, b) => withCall(simple({ kind: 'client', v, b, subject: 'We got your message', preheader: 'A person answers within one business day.', heading: 'We got your message',
    lines: ['Thank you for writing to CleanGuys. A person on our team reads your message and answers within one business day.'],
    cta: ['Ask for a quote', '/quote'], after: ['Anything to add? Reply to this email. Did you not write to us? Then you can ignore it.'] }), v, b),
  client_request_declined: (v, b) => simple({ kind: 'client', v, b, subject: 'About your CleanGuys quote request', preheader: 'We cannot take this one on. The reason is inside.', heading: 'About your request',
    lines: [`Thank you for asking us${s(v.service) ? ` about ${s(v.service)}` : ''}. We cannot take on request ${s(v.number)}.`, sentence(v.reason)], cta: ['See what we do', '/services'], after: ['Did we get something wrong, or can it be done another way? Reply to this email and we will look again.'] }),
  // the whole deposit, or the rest of it when a part is in
  client_deposit_waiting: (v, b) => simple({ kind: 'client', v, b, subject: s(v.paid) ? 'The rest of your CleanGuys deposit' : 'One step left to book your CleanGuys job', preheader: s(v.paid) ? `${s(v.paid)} is in. The other ${s(v.deposit)} books your job.` : `Your agreement is signed. The ${s(v.deposit)} deposit books your job.`, heading: 'One step left',
    lines: [s(v.paid) ? `We have ${s(v.paid)} of the deposit for ${s(v.service, 'your job')}. Thank you. The other ${s(v.deposit)} is the last step, and then your job is booked.` : `You signed the agreement for ${s(v.service, 'your job')}. Thank you. The ${s(v.deposit)} deposit is the last step, and then your job is booked.`],
    rows: rowsOf([['Quote', v.number], ['Already in', v.paid], [s(v.paid) ? 'Left of the deposit' : 'Deposit', v.deposit], ['Open until', v.valid_until]]), cta: [s(v.paid) ? 'Pay the rest' : 'Pay the deposit', v.quote_url ?? '/account'], after: ['Paid in the last few minutes? Then you are set. Any questions? Reply to this email.'] }),
  client_date_proposed: (v, b) => simple({ kind: 'client', v, b, subject: 'Can we come on another day?', preheader: `${s(v.date)} for job ${s(v.job_number)}. Say yes or no with one tap.`, heading: 'Can we come on another day?',
    lines: [`Your visit is booked for ${s(v.old_date)}. We would like to move it to ${s(v.date)}.`, ...(s(v.note) ? [s(v.note)] : [])],
    rows: rowsOf([['Job', v.job_number], ['Service', v.service], ['New date', v.date], ['Arrival window', fromTo(v.window)]]), cta: ['Answer now', v.url ?? '/account/jobs'],
    after: [`Please answer by ${s(v.until, 'tomorrow')}${stop(v.until)} Until you say yes, the booked day stays.`] }),
  client_date_reminder: (v, b) => simple({ kind: 'client', v, b, subject: 'Your new date waits for an answer', preheader: `Does ${s(v.date)} work for job ${s(v.job_number)}?`, heading: `Does ${s(v.date, 'the new date')} work?`,
    lines: [`We asked to move your visit from ${s(v.old_date)} to ${s(v.date)}. A yes or no is all we need.`],
    rows: rowsOf([['Job', v.job_number], ['New date', v.date], ['Answer by', v.until]]), cta: ['Answer now', v.url ?? '/account/jobs'], after: ['Neither day works? Say no and we will call you to find a better one.'] }),
  client_date_expired: (v, b) => simple({ kind: 'client', v, b, subject: 'The new date we asked for is closed', preheader: `Your visit is still on ${s(v.old_date)}.`, heading: 'The new date is closed',
    lines: v.taken ? [`Thank you for your yes to ${s(v.date)} for job ${s(v.job_number)}. The crew took another job that day before your answer came. We are sorry.`, `Your visit is still booked for ${s(v.old_date)}. We call you to agree the day.`]
      : [`We asked about ${s(v.date)} for job ${s(v.job_number)} and did not hear back, so we closed that date.`, `Your visit is still booked for ${s(v.old_date)}. We call you if that day is a problem on our side.`],
    cta: ['See your job', v.url ?? '/account/jobs'], after: ['Want to settle it now? Reply to this email with the days that suit you.'] }),
  client_change_expired: (v, b) => simple({ kind: 'client', v, b, subject: 'The day you asked for has passed', preheader: `Job ${s(v.job_number)}: tell us another day that suits you.`, heading: 'We owe you an answer',
    lines: [`You asked us to come on ${s(v.date)} for job ${s(v.job_number)}. We did not answer in time. We are sorry.`, 'A member of our team calls you to agree a day. You can also choose another day on your job page.'], cta: ['Choose another day', v.url ?? '/account/jobs'] }),
  client_book_again: (v, b) => simple({ kind: 'client', v, b, subject: 'Ready for the next clean?', preheader: `Your last job with us was on ${s(v.last, 'a while ago')}.`, heading: 'Ready for the next clean?',
    lines: [`We did ${s(v.service, 'your job')} for you on ${s(v.last, 'your last visit')}. Is something else due around the house? Ask for a quote and we answer within one business day.`], cta: ['Ask for a quote', v.url ?? '/quote'], after: ['You do not have to do anything if all is well.'] }),
  staff_date_answered: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A client answered a new date'), preheader: `${s(v.date)} on ${s(v.job_number)}.`, heading: s(v.result) === 'accepted' ? 'The client said yes' : s(v.result) === 'declined' ? 'The client said no' : s(v.result) === 'clash' ? 'The crew is no longer available' : 'No answer in time',
    lines: [s(v.result) === 'accepted' ? 'The job has moved to the new date, and its crew company was told.' : s(v.result) === 'clash' ? 'The client said yes, but the crew took another job that day. The job stays where it was. Call the client to agree a day.' : 'The job stays where it was. Call the client to agree a day.'], rows: rowsOf([['Job', v.job_number], ['New date', v.date], ['They wrote', v.note]]), cta: ['Open the job', v.url] }),
  client_quote_expired: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys quote has ended', preheader: 'Still interested? We can send a fresh quote today.', heading: 'Your quote has ended',
    lines: [`Your quote ${s(v.number)} for ${s(v.service, 'your job')} has passed its date, so we closed it.`, 'Still want the work done? Reply to this email or ask again online and we will send a fresh quote within one business day.'],
    cta: ['Ask for a new quote', '/quote'] }),
  client_quote_withdrawn: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys quote was withdrawn', preheader: `Quote ${s(v.number)} is no longer open.`, heading: 'Your quote was withdrawn',
    lines: [`We withdrew quote ${s(v.number)} for ${s(v.service, 'your job')}.${s(v.reason) ? ` ${sentence(v.reason)}` : ''}`, 'A member of our team will be in touch with the next step. Questions? Reply to this email.'] }),
  client_agreement_signed: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys service agreement is signed', preheader: s(v.deposit) ? `One step left: pay the ${s(v.deposit)} deposit.` : 'Thank you. Your job is booked.', heading: 'Agreement signed',
    lines: [`Thank you for signing the service agreement for quote ${s(v.number)}. A copy is in your account.`, ...(s(v.deposit) ? [`One step left: pay the ${s(v.deposit)} deposit and your job is booked.`] : ['Your job is booked. We email you when your crew and arrival window are set.'])],
    cta: s(v.deposit) ? ['Pay the deposit', v.quote_url] : ['See your quote', v.quote_url ?? '/account'] }),
  client_booking_confirmed: (v, b) => simple({ kind: 'client', v, b, subject: 'You are booked with CleanGuys', preheader: `Job ${s(v.job_number)} is booked. We confirm your crew next.`, heading: 'You are booked',
    lines: ['Thank you for choosing CleanGuys. Your job is booked and our dispatch team is lining up your crew.'],
    rows: rowsOf([['Job', v.job_number], ['Service', v.service], ['Date asked', v.date], ['Total with HST', v.total], ['Deposit paid', v.deposit]]),
    cta: ['See your job', '/account'], after: ['You get an email with your crew and arrival window before the day. Need to change something? You can ask from your account.'] }),
  client_payment_receipt: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys receipt', preheader: `${s(v.amount)} received. Thank you.`, heading: 'Payment received',
    lines: ['Thank you. Here is your receipt.'], rows: rowsOf([['Amount', v.amount], ['For', v.what], ['Reference', v.reference], ['Job', v.job_number], ['Card', v.card]]), cta: ['See your account', '/account'] }),
  client_etransfer_declined: (v, b) => simple({ kind: 'client', v, b, subject: 'Your e-Transfer did not work', preheader: `${s(v.amount)} is still to pay. What went wrong is inside.`, heading: 'Your e-Transfer did not work',
    lines: [`We could not take in your e-Transfer for ${s(v.job_number) ? `job ${s(v.job_number)}` : `${/-I-/.test(s(v.number)) ? 'invoice' : 'quote'} ${s(v.number)}`}.`, s(v.reason), 'Please send it again, or pay another way. The page shows how.'],
    rows: rowsOf([['Still to pay', v.amount], ['For', v.number]]), cta: ['See how to pay', v.pay_url ?? '/account'], after: ['Did your bank say it went through? Reply to this email with its reference and we will look again.'] }),
  client_payment_corrected: (v, b) => { const of = `${s(v.job_number) ? 'job' : /-I-/.test(s(v.number)) ? 'invoice' : 'quote'} ${s(v.number)}`; return simple({ kind: 'client', v, b, subject: 'We put a payment right', preheader: s(v.left) ? `${s(v.left)} is left to pay on ${of}.` : `Nothing for you to do on ${of}.`, heading: 'We put a payment right',
    lines: [putRight(v, of), ...(s(v.left) ? [] : ['There is nothing for you to do.'])], rows: rowsOf([['Payment', v.amount], ['Right amount', v.new_amount], ['Left to pay', v.left]]),
    ...(s(v.pay_url) ? { cta: ['See what is left', v.pay_url] as [string, unknown] } : b.partner ? {} : { cta: ['See your account', '/account'] as [string, unknown] }), after: ['Does this look wrong to you? Reply to this email and a person checks it with you.'] }); },
  client_payment_failed: (v, b) => simple({ kind: 'client', v, b, subject: 'Your card did not go through', preheader: 'Nothing was charged. Try again with the link inside.', heading: 'Your card did not go through',
    lines: [`Your payment of ${s(v.amount)} for ${s(v.reference)} did not go through, so nothing was charged.`, ...(v.saved === true ? [s(v.again) ? `This was your saved card. We try it once more on ${s(v.again)}, or you can pay now with any card.` : 'This was your saved card, and we do not try it again for this invoice. Please pay with the link below.'] : ['Try again with the same card or another one. If your bank asks you to confirm, approve it in your banking app first.'])],
    cta: [v.saved === true ? 'Pay the invoice' : 'Try again', v.pay_url ?? '/account'], after: ['Stuck? Reply to this email and we will sort it out with you.'] }),
  client_refund_issued: (v, b) => backByHand(v) ? simple({ kind: 'client', v, b, subject: 'Your CleanGuys refund', preheader: `${s(v.amount)} went back to you ${backByHand(v)}.`, heading: 'Your refund',
    lines: [`We gave you ${s(v.amount)} back ${backByHand(v)}. Not there yet? Reply to this email and we will look at it right away.`], rows: rowsOf([['Amount', v.amount], ['Reference', v.reference]]) })
    : simple({ kind: 'client', v, b, subject: 'Your CleanGuys refund is on its way', preheader: gift(v) ? `${s(v.amount)} is back on your gift card.` : `${s(v.amount)} is on its way back to your card.`, heading: 'Your refund is on its way',
    lines: [gift(v) ? `We put ${s(v.amount)} back on the gift card you paid with. You can use it right away, with the same code.` : `We sent ${s(v.amount)} back to your card${s(v.card) ? ` ending in ${s(v.card)}` : ''}. Banks usually show it within 5 to 10 business days.`], rows: rowsOf([['Amount', v.amount], ['Reference', v.reference]]) }),
  client_extra_charge: (v, b) => { const less = v.less === true || v.less === 'true', later = v.later === true || v.later === 'true', owes = s(v.left) !== '' && s(v.left) !== '$0.00', pay = owes && !later && s(v.pay_url) !== '';
    return simple({ kind: 'client', v, b, subject: `The price of your CleanGuys job ${s(v.job_number)} changed`, preheader: `${s(v.label)}: ${less ? 'minus ' : ''}${s(v.amount)} with HST.`, heading: less ? 'Your price went down' : 'A charge was added',
      lines: [less ? `We took this off the price of job ${s(v.job_number)}.` : `As agreed, we added this to job ${s(v.job_number)}.`,
        s(v.credit) ? `You already paid more than the new price, so ${s(v.credit)} comes back to you. We email you when it is on its way.` : s(v.left) === '' ? 'There is nothing to pay today. Anything still open comes on an invoice.' : !owes ? 'There is nothing left to pay.' : later ? 'There is nothing to pay today. The rest is on your invoice when the job is done.' : `${s(v.left)} is left to pay${s(v.due) ? ` by ${s(v.due)}` : ''}.`],
      rows: rowsOf([['For', v.label], [less ? 'Taken off, with HST' : 'Added, with HST', v.amount], ['New total with HST', v.total], ['Left to pay', v.left]]), cta: pay ? [`Pay ${s(v.left)}`, s(v.pay_url)] : ['See your job', '/account'], after: ['Something not right? Reply to this email and we will look at it right away.'] }); },
  client_change_received: (v, b) => simple({ kind: 'client', v, b, subject: 'We got your change request', preheader: `You asked for ${changeWhat(v)} on job ${s(v.job_number)}.`, heading: 'We got your request',
    lines: [`You asked for ${changeWhat(v)} on job ${s(v.job_number)}. Our dispatch team answers within one business day.`], cta: ['See your job', '/account'] }),
  client_change_approved: (v, b) => simple({ kind: 'client', v, b, subject: 'Your change is approved', preheader: `Job ${s(v.job_number)}: we approved ${changeWhat(v)}.`, heading: 'Your change is approved',
    lines: [`Good news: we approved ${changeWhat(v)} for job ${s(v.job_number)}.`, ...(s(v.amount) ? [`The added time is ${s(v.amount)} with HST.${s(v.total) ? ` Your new total is ${s(v.total)}${s(v.left) ? `, with ${s(v.left)} left to pay` : ''}.` : ''}`] : []), ...(s(v.answer) ? [sentence(v.answer)] : [])], cta: ['See your job', '/account'] }),
  client_change_declined: (v, b) => simple({ kind: 'client', v, b, subject: 'About your change request', preheader: `We could not make that change on job ${s(v.job_number)}.`, heading: 'About your change request',
    lines: [`We could not approve ${changeWhat(v)} on job ${s(v.job_number)}.`, ...(s(v.answer) ? [sentence(v.answer)] : []), 'Your booking stays as it was. Reply to this email and we will find something that works.'], cta: ['See your job', '/account'] }),
  client_job_cancelled: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys job is cancelled', preheader: `Job ${s(v.job_number)} is cancelled.`, heading: 'Your job is cancelled',
    lines: [`Job ${s(v.job_number)} for ${s(v.service, 'your service')} is cancelled.`, s(v.refund) ? `We are sending ${s(v.refund)} back the way you paid. You get an email when it is on its way.` : 'There is nothing to refund on this job.',
      ...(s(v.fee) ? [`As set out in your service agreement, ${s(v.fee)} of your deposit is kept for the late cancellation.`] : [])],
    cta: ['Book another date', '/quote'], after: ['We hope to see you again soon.'] }),
  client_job_cancelled_by_us: (v, b) => simple({ kind: 'client', v, b, subject: 'We had to cancel your CleanGuys job', preheader: `Job ${s(v.job_number)} is cancelled. Everything you paid comes back.`, heading: 'We had to cancel your job',
    lines: [`We are sorry: we had to cancel job ${s(v.job_number)} for ${s(v.service, 'your service')}.`, ...(s(v.reason) ? [sentence(v.reason)] : []), s(v.refund) ? `Everything you paid, ${s(v.refund)}, comes back the way you paid.` : 'Nothing was charged.'],
    after: ['Reply to this email and we will book you on the next available date first.'] }),
  client_balance_overdue: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys invoice is past due', preheader: `Invoice ${s(v.number)}, ${s(v.amount)}, was due ${s(v.due)}.`, heading: 'A friendly reminder',
    lines: [`Invoice ${s(v.number)}${s(v.job_number) ? ` for job ${s(v.job_number)}` : s(v.what) ? `, ${s(v.what)},` : ''} was due on ${s(v.due)}. If you have paid in the last day or two, thank you, and please ignore this.`],
    rows: rowsOf([['Invoice', v.number], ['Amount', v.amount], ['Due', v.due]]), cta: ['Pay your invoice', v.pay_url ?? '/account'] }),
  client_invoice_cancelled: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys invoice is cancelled', preheader: `Nothing is owed on ${s(v.number, 'it')}.`, heading: 'Your invoice is cancelled',
    lines: [`We cancelled invoice ${s(v.number)}. You owe nothing on it, and its pay link no longer takes money.`], rows: rowsOf([['Invoice', v.number], ['For', v.what], ['Amount', v.amount], ['Why', v.reason]]), after: ['Did you already send the money? Reply to this email and we look at it right away.'] }),
  client_card_on: (v, b) => simple({ kind: 'client', v, b, subject: 'Your card pays your repeat visits', preheader: 'You agreed to this today. You can take the card off any time.', heading: 'Your card is saved',
    lines: ['You agreed to this when you paid:', s(v.words), 'You get each invoice by email first, and a receipt after each payment.'], rows: rowsOf([['Repeat visits', v.number], ['Card', v.card]]),
    ...(b.partner ? {} : { cta: ['See or take off your card', '/account'] as [string, unknown] }), after: ['Want to take the card off? Use your account or reply to this email. Did you not agree to this? Reply now and we take it off.'] }),
  client_card_off: (v, b) => simple({ kind: 'client', v, b, subject: 'Your card is off', preheader: 'We no longer charge it. You pay each invoice yourself.', heading: 'Your card is off',
    lines: ['We no longer charge your saved card for your repeat visits. Each invoice comes by email with a link to pay it. The visits go on as planned.'], rows: rowsOf([['Repeat visits', v.number], ['Card', v.card]]), after: ['Did you not ask for this? Reply to this email.'] }),
  client_balance_final: (v, b) => simple({ kind: 'client', v, b, subject: 'Second reminder: your CleanGuys invoice', preheader: `Invoice ${s(v.number)} is still open.`, heading: 'Your invoice is still open',
    lines: [`Invoice ${s(v.number)} for ${s(v.amount)} is still open. Please pay it this week, or reply to this email if something is holding it up and we will help.`],
    rows: rowsOf([['Invoice', v.number], ['Amount', v.amount], ['Due', v.due]]), cta: ['Pay your invoice', v.pay_url ?? '/account'] }),
  staff_quote_accepted: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A quote was accepted'), preheader: 'Schedule the job: it is on the Dispatch list.', heading: 'A quote was accepted',
    lines: [v.booked_by_staff === true || v.booked_by_staff === 'true' ? 'Booked by staff without the client signature.' : 'The client signed online and paid any deposit.'],
    rows: rowsOf([['Quote', v.number], ['Job', v.job_number], ['Total', v.total]]), cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_quote_declined: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A quote was declined'), preheader: 'Call the client: a To-do is open.', heading: 'A quote was declined',
    lines: ['The client declined the quote. A follow-up To-do is open.'], rows: rowsOf([['Quote', v.number], ['Total', v.total], ['Reason', v.reason || 'None given']]), cta: ['Open the quote', v.url ?? '/staff/quotes'] }),
  staff_quote_expired: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A quote expired'), preheader: 'The lead is back with Sales.', heading: 'A quote expired',
    lines: ['The quote passed its date unanswered. The lead is back with Sales, with a To-do to call.'], rows: rowsOf([['Quote', v.number], ['Total', v.total]]), cta: ['Open the lead', v.url ?? '/staff/leads'] }),
  staff_payment_received: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A payment came in'), preheader: `${s(v.amount)} on ${s(v.number)}.`, heading: 'A payment came in',
    lines: ['A deposit was paid online.'], rows: rowsOf([['Quote', v.number], ['Amount', v.amount]]), cta: ['Open it', v.url ?? '/staff/payments'] }),
  staff_payment_failed: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A card did not go through'), preheader: 'The client was emailed a link to try again.', heading: 'A card did not go through',
    lines: ['The client was emailed, and texted where we have a number, with a link to try again.'], rows: rowsOf([['Reference', v.reference], ['Amount', v.amount]]), cta: ['Open payments', v.url ?? '/staff/payments'] }),
  card_payment_refused: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A customer cannot pay by card'), preheader: 'The card processor refused to open the payment.', heading: 'A customer cannot pay by card',
    lines: [s(v.title, 'A customer cannot pay by card'), s(v.detail)], cta: ['Open payments', v.url ?? '/staff/payments'] }),
  staff_approval_needed: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A refund waits for approval'), preheader: `${s(v.amount)} on ${s(v.job_number)}.`, heading: 'A refund waits for you',
    lines: ['Approve or decline it on the Approvals page. The person who asked for a refund never approves it.'], rows: rowsOf([['Job', v.job_number], ['Amount', v.amount], ['Reason', v.reason]]), cta: ['Open Approvals', v.url ?? '/staff/approvals'] }),
  staff_change_request: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A client asks for a change'), preheader: `${changeWhat(v)} on ${s(v.job_number)}.`, heading: 'A client asks for a change',
    lines: [`The client asks for ${changeWhat(v)}. Answer it on the job.`], rows: rowsOf([['Job', v.job_number], ['Note', v.note]]), cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_cancellation_received: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A client cancelled a job'), preheader: `Job ${s(v.job_number)} is cancelled.`, heading: 'A client cancelled a job',
    lines: ['Any refund owed is on the Approvals page for Finance.'], rows: rowsOf([['Job', v.job_number], ['Fee kept', v.fee], ['Refund owed', v.refund]]), cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_digest_morning: (v, b) => {
    const list = DIGEST[s(v.role)] ?? DIGEST.admin!;
    return simple({ kind: 'staff', v, b, subject: 'Your CleanGuys morning digest', preheader: `${s(v.todos, '0')} open To-dos today.`, heading: `Good morning${s(v.first_name) ? `, ${s(v.first_name)}` : ''}`, greet: false,
      lines: [`Here is where things stand on ${s(v.date, 'today')}.`], rows: list.map(([k, label]) => [label, s(v[k], '0')] as Row), cta: ['Open the staff portal', '/staff'] });
  },
  staff_digest_evening: (v, b) => digest({ v, b, subject: `Your day at CleanGuys: ${s(v.date, 'today')}`, preheader: 'What happened today and what waits for tomorrow.', heading: `Good evening${s(v.first_name) ? `, ${s(v.first_name)}` : ''}`,
    line: `This is what happened on ${s(v.date, 'this day')}.`, none: `A quiet day: nothing new on ${s(v.date, 'this day')}.`, waits: 'This waits for tomorrow:' }),
  staff_digest_week: (v, b) => digest({ v, b, subject: `Your week at CleanGuys, to ${s(v.date, 'today')}`, preheader: 'The last 7 days beside the 7 before.', heading: `Your week${s(v.first_name) ? `, ${s(v.first_name)}` : ''}`,
    line: `${s(v.from, 'The last 7 days')} to ${s(v.date, 'today')}, beside the 7 days before.`, none: 'A quiet week: nothing new in the last 7 days.', waits: 'This waits for you:' }),
  client_day_summary: (v, b) => daySummary(v, b, '/account'),
  subcontractor_day_summary: (v, b) => daySummary(v, b, '/subcontractor')
} satisfies Record<string, Template>);

// Subcontractors (0037) and partner sites (0038): every step of a company's work with CleanGuys, in CleanGuys' look.
// The same moment also lands in the portal's bell; the button opens the portal page it is about.
const sub = (o: { v: Vars; b: Brand; subject: string; preheader: string; heading: string; lines: string[]; rows?: Row[]; cta?: string; after?: string[] }): Part =>
  simple({ kind: 'client', v: o.v, b: o.b, subject: o.subject, preheader: o.preheader, heading: o.heading, lines: o.lines, rows: o.rows, cta: [o.cta ?? 'Open the subcontractor portal', o.v.url ?? '/subcontractor'], after: o.after });
const docKind = (v: Vars) => s(v.kind, 'insurance');
Object.assign(TEMPLATES, {
  subcontractor_application_received: (v, b) => withCall(simple({ kind: 'client', v, b, subject: 'We got your CleanGuys subcontractor application', preheader: 'Dispatch reviews it within two business days.', heading: 'Thanks for applying',
    lines: [`Thanks for applying to take jobs with CleanGuys as ${s(v.company, 'a subcontractor')}.`, 'Our dispatch team reviews every application within two business days. When you are approved you get an email to set up your account: business details, insurance and WSIB proof, payouts and the agreement.'],
    after: ['Questions in the meantime? Reply to this email.'] }), v, b),
  subcontractor_onboarding: (v, b) => sub({ v, b, subject: 'You are approved: set up your CleanGuys account', preheader: 'Five short steps and job offers start.', heading: 'Your application is approved',
    lines: [`Welcome. ${s(v.company, 'Your company')} is approved to work with CleanGuys. Sign in with this email address and finish five steps:`, 'Your business details. Your services and areas. Insurance and WSIB proof with their expiry dates. Your payout account. The subcontractor agreement, signed online.', 'When every step is done your company is active and job offers start.'],
    cta: 'Set up your account' }),
  subcontractor_step: (v, b) => sub({ v, b, subject: `Next step for ${s(v.company, 'your company')}: ${s(v.action, 'finish your set-up')}`, preheader: s(v.time) ? `It takes about ${s(v.time)}.` : 'It takes a few minutes.', heading: s(v.action, 'Finish your set-up'),
    lines: [...(s(v.why) ? [s(v.why)] : []), ...(s(v.time) ? [`It takes about ${s(v.time)}.`] : []), ...(s(v.bring) ? [`Have ready: ${s(v.bring)}.`] : [])], cta: 'Do it now', after: ['Something not clear? Reply to this email and a person helps you.'] }),
  subcontractor_application_declined: (v, b) => simple({ kind: 'client', v, b, subject: 'About your CleanGuys subcontractor application', preheader: 'We cannot take your application forward right now.', heading: 'About your application',
    lines: [`Thank you for applying as ${s(v.company, 'a subcontractor')}. We cannot take your application forward right now.`, ...(s(v.reason) ? [s(v.reason)] : []), 'Things change through the seasons. You are welcome to apply again later.'] }),
  subcontractor_document_approved: (v, b) => sub({ v, b, subject: `Your ${docKind(v)} proof is approved`, preheader: `Approved until ${s(v.expires_on, 'its expiry date')}.`, heading: 'Document approved',
    lines: [`Your ${docKind(v)} proof is approved and counts until ${s(v.expires_on, 'its expiry date')}. We remind you before it expires.`] }),
  subcontractor_document_rejected: (v, b) => sub({ v, b, subject: `Your ${docKind(v)} proof needs another look`, preheader: 'Upload a new copy in the portal.', heading: 'Document needs another look',
    lines: [`We could not approve the ${docKind(v)} proof you uploaded.`, ...(s(v.note) ? [`What to fix: ${s(v.note)}`] : []), 'Upload a new copy on your onboarding page.'], cta: 'Upload a new copy' }),
  subcontractor_document_due: (v, b) => sub({ v, b, subject: `Your ${docKind(v)} proof expires on ${s(v.expires_on, 'soon')}`, preheader: 'Upload the new one to keep your offers coming.', heading: 'A document expires soon',
    lines: [`Your ${docKind(v)} proof expires on ${s(v.expires_on, 'soon')}. Upload the renewed one before then: on the expiry day offers pause until a current copy is approved.`], cta: 'Upload the new one' }),
  subcontractor_agreement_signed: (v, b) => sub({ v, b, subject: 'Your CleanGuys subcontractor agreement is signed', preheader: 'A signed copy is kept for you.', heading: 'Agreement signed',
    lines: ['Thank you for signing the subcontractor agreement. A signed copy is kept with your account.'] }),
  subcontractor_paused: (v, b) => sub({ v, b, subject: 'Your CleanGuys job offers are paused', preheader: 'See why and what brings them back.', heading: 'Offers are paused',
    lines: [s(v.reason) === 'documents' ? 'Your insurance or WSIB proof has expired, so new job offers are paused. Upload the current copy and offers come back as soon as it is approved.'
      : s(v.reason) === 'quality' ? 'Several quality concerns are open on your company, so new job offers are paused while Dispatch reviews them with you.'
      : `New job offers are paused.${s(v.reason) ? ` ${sentence(v.reason)}` : ''}`, 'Jobs you already accepted stay yours unless Dispatch tells you otherwise.'], after: ['Questions? Reply to this email.'] }),
  subcontractor_week: (v, b) => sub({ v, b, subject: 'Your week with CleanGuys', preheader: `${s(v.done, '0')} finished last week, ${s(v.ahead, '0')} booked this week.`, heading: 'Your week with CleanGuys',
    lines: [`Here is how ${s(v.week, 'last week')} went, and what is booked for you this week.`], rows: rowsOf([['Jobs finished', v.done], ['Pay approved last week', v.approved], ['Pay still to be reviewed', v.waiting], ['Jobs booked this week', v.ahead]]),
    cta: 'See your earnings', after: ['Something does not add up? Reply to this email and we will check it with you.'] }),
  subcontractor_terms_change: (v, b) => sub({ v, b, subject: `From ${s(v.from, 'soon')}: ${s(v.what, 'a change to your terms')}`, preheader: 'A change to how we work together. The words are inside.', heading: 'A change to the terms',
    lines: [`From ${s(v.from, 'the date below')} this changes: ${s(v.what)}.`, s(v.detail)], cta: 'Read it in the portal', after: ['Questions, or you do not agree? Reply to this email before that day.'] }),
  subcontractor_terms_cancelled: (v, b) => sub({ v, b, subject: `This change is off: ${s(v.what, 'the terms stay')}`, preheader: 'The terms stay as they are.', heading: 'The change is off',
    lines: [`We told you about a change from ${s(v.from, 'a later day')}: ${s(v.what)}. It does not go ahead. The terms stay as they are.`] }),
  subcontractor_fee_change: (v, b) => sub({ v, b, subject: `The fee of your CleanGuys site is now ${s(v.fee)} percent`, preheader: `It was ${s(v.was)} percent.`, heading: 'The fee of your site changed',
    lines: [`Our fee on jobs from your own site is now ${s(v.fee)} percent. It was ${s(v.was)} percent. It counts for every job from your site that you finish from now on, also the ones that are booked already. Jobs you finished before keep the fee of that day.`], cta: 'Open your site', after: ['Questions? Reply to this email.'] }),
  subcontractor_pay_terms: (v, b) => sub({ v, b, subject: 'Your CleanGuys pay terms', preheader: 'What you are paid for each job from now on.', heading: 'Your pay terms',
    lines: [`These are the pay terms of ${s(v.company, 'your company')} for each job you take from now on.`, ...(Array.isArray(v.terms) ? v.terms.map((t) => s(t)).filter(Boolean) : []), 'Jobs you already took keep the pay you accepted. When an offer shows an amount, that amount counts.'],
    cta: 'Read them in the portal', after: ['Questions? Reply to this email.'] }),
  subcontractor_sign_again: (v, b) => sub({ v, b, subject: `${v.reminder === true ? 'Reminder: please sign' : 'Please sign'} the new agreement by ${s(v.due, 'the date below')}`, preheader: 'It takes about 5 minutes, online.', heading: 'A new agreement to sign',
    lines: [`Our subcontractor agreement has a new version. Please read it and sign it online by ${s(v.due, 'the date in the portal')}.`, `What changed: ${sentence(v.what)}`, 'The agreement you signed stays in place until you sign the new one.'],
    cta: 'Read and sign', after: ['Questions, or you do not agree? Reply to this email before that day.'] }),
  // the words are an Admin's, one message at a time (0263)
  subcontractor_invite: (v, b) => simple({ kind: 'client', v, b, subject: s(v.subject, 'Jobs for your crew'), preheader: 'You choose which jobs to take.', heading: s(v.subject, 'Jobs for your crew'),
    lines: s(v.text, 'We are looking for exterior property crews to take jobs with us.').split(/\n{2,}/).map((x) => x.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean), cta: ['See how it works and apply', v.url ?? '/become-a-subcontractor'],
    after: [...(s(v.by) ? [s(v.by)] : []), `We write to ${s(v.company, 'your company')} because your crew does this kind of work. One tap below and we do not write again.`] }),
  subcontractor_resumed: (v, b) => sub({ v, b, subject: 'Your CleanGuys job offers are back on', preheader: 'New offers reach you again.', heading: 'Offers are back on',
    lines: ['Your company is active again. New job offers reach you in the portal and by email.'] }),
  subcontractor_job_offer: (v, b) => sub({ v, b, subject: `Job offer: ${s(v.service, 'a job')} on ${s(v.date, 'a date soon')}`, preheader: `${s(v.payout)} payout. First to accept takes it.`, heading: 'A new job offer',
    lines: ['A job matching your services and areas is open. The first company to accept takes it.'], rows: rowsOf([['Service', v.service], ['Date', v.date], ['Area', v.area], ['Your payout', v.payout], ['Open until', v.expires]]), cta: 'See the offer' }),
  subcontractor_job_assigned: (v, b) => sub({ v, b, subject: `Job ${s(v.job_number)} is offered to you`, preheader: `${s(v.service)} on ${s(v.date)}. Please answer soon.`, heading: 'A job offered to you',
    lines: ['Dispatch picked your company for this job. Accept or decline it in the portal so we can tell the client.'], rows: rowsOf([['Job', v.job_number], ['Service', v.service], ['Date', v.date], ['Area', v.area], ['Your payout', v.payout], ['Open until', v.expires]]), cta: 'Answer the offer' }),
  subcontractor_job_confirmed: (v, b) => sub({ v, b, subject: `Job ${s(v.job_number)} is yours`, preheader: `${s(v.service)} on ${s(v.date)}.`, heading: 'The job is yours',
    lines: ['You accepted this job. The address, the work and the checklist are in the portal. The client is told their job is booked.'], rows: rowsOf([['Job', v.job_number], ['Service', v.service], ['Date', v.date], ['Your payout', v.payout]]), cta: 'Open the job' }),
  subcontractor_job_removed: (v, b) => sub({ v, b, subject: `Job ${s(v.job_number)} was taken back`, preheader: 'You do not need to go to this job.', heading: 'A job was taken back',
    lines: [`Dispatch took job ${s(v.job_number)}${s(v.date) ? ` on ${s(v.date)}` : ''} back from your company. You do not need to go.`, ...(s(v.reason) ? [`Why: ${s(v.reason)}`] : [])] }),
  subcontractor_client_problem: (v, b) => sub({ v, b, subject: `The client reports a problem on job ${s(v.job_number)}`, preheader: 'Stay on site. Dispatch is on it.', heading: 'A problem on your job',
    lines: [`The client told us about job ${s(v.job_number)}: ${s(v.about, 'a problem')}.`, 'Stay on site if it is safe, and ask the client what you can put right now. Dispatch has the report and follows up.', 'If anyone is hurt or in danger, call 911 first.'], cta: 'Open the job' }),
  subcontractor_issue_answered: (v, b) => sub({ v, b, subject: `Dispatch answered your report on job ${s(v.job_number)}`, preheader: s(v.answer).slice(0, 90), heading: 'Dispatch answered',
    lines: [`About job ${s(v.job_number)}:`, s(v.answer)], cta: 'Open the job' }),
  subcontractor_quality_flag: (v, b) => sub({ v, b, subject: 'A quality concern on your CleanGuys work', preheader: `${s(v.kind, 'Quality')}${s(v.job_number) ? ` on job ${s(v.job_number)}` : ''}.`, heading: 'A quality concern',
    lines: [`Dispatch recorded a concern${s(v.job_number) ? ` on job ${s(v.job_number)}` : ''}: ${s(v.kind, 'quality')}.`, s(v.note), 'Reply to this email if you see it differently. Several open concerns pause new offers until they are closed.'] }),
  subcontractor_payout_approved: (v, b) => sub({ v, b, subject: `Payout approved: ${s(v.amount)} for job ${s(v.job_number)}`, preheader: `It is sent on ${s(v.date, 'the payout date')}.`, heading: 'Payout approved',
    lines: [`Your payout for job ${s(v.job_number)} is approved. It is sent to your payout account on ${s(v.date, 'the payout date')}.`], rows: rowsOf([['Job', v.job_number], ['Amount', v.amount]]), cta: 'See your earnings' }),
  subcontractor_payout_sent: (v, b) => sub({ v, b, subject: `Payout sent: ${s(v.amount)} for job ${s(v.job_number)}`, preheader: 'Banks usually show it in 2 business days.', heading: 'Payout sent',
    lines: [`We sent ${s(v.amount)} for job ${s(v.job_number)} to your payout account. Banks usually show it within 2 business days.`], cta: 'See your earnings' }),
  subcontractor_statement_ready: (v, b) => sub({ v, b, subject: `Your statement for ${s(v.month, 'last month')}`, preheader: `${s(v.left)} is carried forward.`, heading: `Your statement for ${s(v.month, 'last month')}`,
    lines: ['Your monthly statement is ready. It lists each finished job once, what was paid to you, and what is carried forward to the next month.', ...(s(v.note) ? [s(v.note)] : [])], rows: rowsOf([['Statement', v.number], ['Earned', v.earned], ['Paid to you', v.paid], ['Carried forward', v.left]]), cta: 'See your statement', after: ['A job missing, or an amount you do not agree with? Reply to this email and Finance checks it with you.'] }),
  subcontractor_site_live: (v, b) => sub({ v, b, subject: 'Your partner site is live', preheader: s(v.site_url), heading: 'Your site is live',
    lines: [`${s(v.brand, 'Your site')} is live at ${s(v.site_url)}. Requests from it go straight to your portal; your clients get every email in your name and colour.`], cta: 'Manage your site' }),
  subcontractor_site_paused: (v, b) => sub({ v, b, subject: 'Your partner site was paused', preheader: s(v.reason).slice(0, 90), heading: 'Your site was paused',
    lines: ['Your partner site is paused and takes no new requests for now.', ...(s(v.reason) ? [`Why: ${s(v.reason)}`] : []), 'Bookings you already have stay yours.'], after: ['Questions? Reply to this email.'] }),
  subcontractor_domain_on: (v, b) => sub({ v, b, subject: 'Your own domain is on', preheader: s(v.domain), heading: v.resumed ? 'Payment received' : 'Your own domain is on',
    lines: [v.resumed ? `Thanks. ${s(v.domain)} stays on for your site.` : `${s(v.domain)} now opens your site, with a secure certificate. Your free address keeps working too.`], cta: 'Manage your site' }),
  subcontractor_domain_payment_failed: (v, b) => sub({ v, b, subject: 'Your own domain payment failed', preheader: `Update your card by ${s(v.date)}.`, heading: 'Your own domain payment failed',
    lines: [`The monthly payment for ${s(v.domain)} did not go through. The domain stays on until ${s(v.date)}. If it is not paid by then, your site goes back to ${s(v.site_url)}.`, 'Update your card and the payment is tried again.'], cta: 'Manage your site' }),
  subcontractor_domain_ending: (v, b) => sub({ v, b, subject: 'Your own domain ends soon', preheader: `On until ${s(v.date)}.`, heading: 'Your own domain ends soon',
    lines: [`You cancelled the monthly payment. ${s(v.domain)} stays on until ${s(v.date)}, then your site goes back to ${s(v.site_url)}.`, 'You can subscribe again any time.'], cta: 'Manage your site' }),
  subcontractor_domain_ended: (v, b) => sub({ v, b, subject: 'Your site is back on its free address', preheader: s(v.site_url), heading: 'Your site is on its free address',
    lines: [`${s(v.domain)} is off, so your site is now at ${s(v.site_url)}. Clients who open the old link there are not lost: add the domain again any time and subscribe.`, 'Your site, prices and requests are unchanged.'], cta: 'Manage your site' }),
  subcontractor_plan_on: (v, b) => sub({ v, b, subject: v.included ? 'Pro is included for your site' : s(v.number).startsWith('PLAN-') ? `Pro is on. Receipt ${s(v.number)}` : 'Pro stays on for your site', preheader: v.included ? 'Nothing to pay.' : `Renews on ${s(v.date, 'the same day each month')}.`, heading: v.included ? 'Pro is included for you' : 'Pro is on',
    lines: [v.included ? `Your partner site has Pro at no charge${s(v.date) ? ` until ${s(v.date)}` : ''}.` : `Your partner site is on Pro. It renews on ${s(v.date, 'the same day each month')} from the same card until you stop it on My site.`,
      'You can use your own domain, show every service, and your site has no "Powered by" line. Your logo is in the emails your clients get.'],
    rows: s(v.number).startsWith('PLAN-') ? rowsOf([['Receipt', v.number], ['Paid', v.amount]]) : [], cta: 'Open My site' }),
  subcontractor_plan_receipt: (v, b) => sub({ v, b, subject: `Pro renewed. Receipt ${s(v.number)}`, preheader: `Paid until ${s(v.date)}.`, heading: 'Pro renewed',
    lines: [`We took the monthly payment for Pro from your card. It is paid until ${s(v.date)}.`], rows: rowsOf([['Receipt', v.number], ['Paid', v.amount]]), after: ['You can stop Pro on My site at any time. It then stays on to the end of the month you paid for.'], cta: 'Open My site' }),
  subcontractor_plan_payment_failed: (v, b) => sub({ v, b, subject: v.last_days ? `Last days of Pro: pay by ${s(v.grace)}` : 'Your Pro payment did not go through', preheader: `Pro stays on until ${s(v.grace)}.`, heading: v.last_days ? 'Pro ends soon' : 'Your Pro payment did not go through',
    lines: [`${v.last_days ? 'We still could not take' : 'We could not take'} the monthly payment of ${s(v.amount)}.${s(v.reason) ? ` The bank said: ${s(v.reason)}` : ''}`, `Pro stays on until ${s(v.grace)}. Pay with another card on My site before then. If it is not paid, your site goes back to the free plan at ${s(v.site_url)}.`], cta: 'Pay with another card' }),
  subcontractor_plan_ending: (v, b) => sub({ v, b, subject: `Pro ends on ${s(v.date)}`, preheader: 'Nothing more is charged.', heading: 'You stopped Pro',
    lines: [`Pro stays on until ${s(v.date)} and nothing more is charged. Then your site goes back to the free plan at ${s(v.site_url)}.`, 'Changed your mind? Press Keep Pro on My site before that day.'], cta: 'Open My site' }),
  subcontractor_plan_ended: (v, b) => sub({ v, b, subject: 'Your site is on the free plan', preheader: s(v.site_url), heading: 'Your site is on the free plan',
    lines: [`Pro has ended. Your site stays up at ${s(v.site_url)}.${s(v.domain) ? ` ${s(v.domain)} no longer opens it.` : ''}`, 'Your prices, your requests and your domain settings are kept. Choose Pro again any time and everything is back.'], cta: 'Open My site' }),
  subcontractor_new_lead: (v, b) => sub({ v, b, subject: `New request from your site: ${s(v.service, 'a job')}`, preheader: `${s(v.number)}${s(v.city) ? `, ${s(v.city)}` : ''}. Quote it in your portal.`, heading: 'A new request from your site',
    lines: ['A client asked for a quote on your site. Send the quote from your portal; the client gets it in your name.'], rows: rowsOf([['Request', v.number], ['Service', v.service], ['City', v.city]]), cta: 'Quote it now' }),
  subcontractor_site_booking: (v, b) => sub({ v, b, subject: `Booked from your site: job ${s(v.job_number)}`, preheader: `${s(v.service)} on ${s(v.date)}.`, heading: 'A booking from your site',
    lines: ['A client accepted your quote. The job is yours for the date they chose.'], rows: rowsOf([['Job', v.job_number], ['Service', v.service], ['Date', v.date], ['Total with HST', v.total]]), cta: 'Open the job' }),
  staff_subcontractor_application: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'New subcontractor application'), preheader: `${s(v.company)}: ${names(v.services)}.`, heading: 'A new subcontractor application',
    lines: ['Approve it to let the company onboard, or decline it with a reason.'], rows: rowsOf([['Company', v.company], ['Services', names(v.services)]]), cta: ['Open the application', v.url ?? '/staff/subcontractors'] }),
  staff_subcontractor_document: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A subcontractor document'), preheader: s(v.company), heading: 'A subcontractor document',
    lines: ['Check the file and its expiry date, then approve it or say what to fix.'], rows: rowsOf([['Company', v.company], ['Document', ({ wsib: 'WSIB proof', insurance: 'Insurance proof' } as Record<string, string>)[s(v.kind)] ?? v.kind]]), cta: ['Open the company', v.url ?? '/staff/subcontractors'] }),
  staff_offer_accepted: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A subcontractor took a job'), preheader: s(v.job_number), heading: 'A job was taken',
    lines: ['The client is told the job is booked.'], rows: rowsOf([['Job', v.job_number], ['Company', v.company]]), cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_offer_unfilled: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'No subcontractor took a job'), preheader: 'Offer it again or assign a company.', heading: 'A job has no company',
    lines: ['Every offer was declined or ran out. Offer it again with another payout, or assign a company by hand.'], rows: rowsOf([['Job', v.job_number]]), cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_job_issue: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A subcontractor reports a problem'), preheader: s(v.kind), heading: 'A problem on a job',
    lines: [s(v.body)], rows: rowsOf([['Job', v.job_number], ['Reported by', v.company], ['About', v.kind]]), cta: ['Answer it', v.url ?? '/staff/jobs'] }),
  staff_job_done: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A subcontractor finished a job'), preheader: s(v.job_number), heading: 'A job is done',
    lines: ['Check the before and after photos and rate the work.'], rows: rowsOf([['Job', v.job_number], ['Company', v.company]]), cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_payout_approval: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A payout to approve'), preheader: `${s(v.amount)} for ${s(v.job_number)}.`, heading: 'A payout to approve',
    lines: ['Approve it once the job is checked. Finance approve up to their limit; an Admin approves above it.'], rows: rowsOf([['Company', v.company], ['Job', v.job_number], ['Payout', v.amount]]), cta: ['Open payouts', v.url ?? '/staff/payouts'] }),
  staff_quality_flag: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A quality flag'), preheader: s(v.company), heading: 'A quality flag',
    lines: [s(v.note)], rows: rowsOf([['Company', v.company], ['About', v.kind]]), cta: ['Open the company', v.url ?? '/staff/subcontractors'] })
} satisfies Record<string, Template>);

Object.assign(TEMPLATES, {
  staff_job_not_ready: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A job is near its start and not ready'), preheader: s(v.detail), heading: 'A job is near its start and not ready',
    lines: [s(v.detail), 'The To do closes by itself when the job is ready. Close it yourself when somebody has it in hand, and the alerts stop.'], cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_job_late: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A crew has not started'), preheader: s(v.detail), heading: 'A crew has not started',
    lines: [s(v.detail), ...(s(v.detail).includes('Call the crew') ? [] : ['Call the crew, then tell the client when they arrive.'])], cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_job_here: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'Somebody is at the door'), preheader: s(v.detail), heading: 'Somebody is at the door',
    lines: [s(v.detail), 'Answer them now. Close the To do when somebody has it in hand, and the alerts stop.'], cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_calendar_conflict: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A calendar clash'), preheader: s(v.reason), heading: 'A calendar clash',
    lines: ['A company is booked at a time it is not available. Move the job, choose another company, or check with them.'], rows: rowsOf([['Job', v.job_number], ['Company', v.company], ['Date', v.date], ['Why', v.reason]]), cta: ['Open the job', v.url ?? '/staff/schedule'] }),
  staff_recurring_changed: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A client changed repeat visits'), preheader: s(v.number), heading: 'Repeat visits changed',
    lines: [`The client ${s(v.status) === 'ended' ? 'stopped' : 'paused'} their repeat visits. Visits already made stay booked; check them with the client.`], rows: rowsOf([['Repeat', v.number]]), cta: ['Open the schedule', v.url ?? '/staff/schedule'] }),
  subcontractor_job_moved: (v, b) => sub({ v, b, subject: `Job ${s(v.job_number)} moved to ${s(v.date, 'a new day')}`, preheader: s(v.window) ? `Arrive ${s(v.window)}${stop(v.window)}` : 'Check the new day in your portal.', heading: 'A job moved',
    lines: [`Job ${s(v.job_number)} is now on ${s(v.date, 'a new day')}${s(v.window) ? `, arriving ${s(v.window)}` : ''}${stop(v.window)} It stays yours.`, 'Not available then? Tell Dispatch from the job page today.'], rows: rowsOf([['Job', v.job_number], ['New date', v.date]]), cta: 'Open the job' }),
  subcontractor_step_changed: (v, b) => sub({ v, b, subject: `Job ${s(v.job_number)}: a step was changed`, preheader: `It now says ${s(v.step, 'another step').toLowerCase()}${s(v.at) ? `, ${s(v.at)}` : ''}.`, heading: 'We changed a job step',
    lines: [`Dispatch changed a step of job ${s(v.job_number)}. You do not have to do anything if this is right.`, 'Is it wrong? Write to Dispatch from the job page.'], rows: rowsOf([['Job', v.job_number], ['Step', v.step], ['When', v.at], ['Why', v.reason]]), cta: 'Open the job' }),
  subcontractor_photos_missing: (v, b) => sub({ v, b, subject: `Add the photos for job ${s(v.job_number)}`, preheader: `The ${s(v.missing, 'before and after')} photo is missing.`, heading: 'Photos missing',
    lines: [`Job ${s(v.job_number)}${s(v.date) ? ` on ${s(v.date)}` : ''} is done, but the ${s(v.missing, 'before and after')} photo is missing. Open the job and add it from your phone.`, 'Photos protect you if the client has a question about the work.'], rows: rowsOf([['Job', v.job_number], ['Missing', v.missing]]), cta: 'Add the photos' }),
  subcontractor_job_cancelled: (v, b) => sub({ v, b, subject: `Job ${s(v.job_number)} was cancelled`, preheader: 'You do not need to go.', heading: 'A job was cancelled',
    lines: [`Job ${s(v.job_number)}${s(v.date) ? ` on ${s(v.date)}` : ''} was cancelled. You do not need to go, and the time is open for other offers.`], rows: rowsOf([['Job', v.job_number]]) }),
  client_recurring_set: (v, b) => simple({ kind: 'client', v, b, subject: 'Your repeat CleanGuys visits are set', preheader: `${s(v.service, 'Your service')} ${s(v.every, 'on repeat')}, next on ${s(v.next, 'the next date')}.`, heading: 'Your repeat visits are set',
    lines: [`${s(v.service, 'Your service')} now repeats ${s(v.every, 'on a schedule')}. We book each visit ahead of time and email you the crew and the window.`, 'You can pause or stop the visits from your account at any time.'],
    rows: rowsOf([['Next visit', v.next], ['Each visit with HST', v.price], ['Until', v.until], ['Reference', v.number]]), cta: ['See your account', '/account'] }),
} satisfies Record<string, Template>);

Object.assign(TEMPLATES, {
  document_to_sign: signMail('document_to_sign'),
  document_reminder: signMail('document_reminder'),
  document_signed: signMail('document_signed'),
  document_withdrawn: signMail('document_withdrawn'),
  staff_document_signed: signMail('staff_document_signed'),
  staff_company_document_due: (v, b) => simple({ kind: 'staff', v, b, subject: `Company document due: ${s(v.title)}`, preheader: `${s(v.title)} is due ${s(v.on)}.`, heading: 'A company document is due',
    lines: [`${s(v.title)} is due on ${s(v.on)} (${days(v.days)} away). Upload the new version in Company documents.`], cta: ['Open Company documents', '/staff/company-documents'] }),
  client_review_request: (v, b) => simple({ kind: 'client', v, b, subject: `How did we do on job ${s(v.job_number)}?`, preheader: 'Two clicks tell us and the crew how it went.', heading: 'How did we do?',
    lines: [`Your ${s(v.service, 'job').toLowerCase()} (job ${s(v.job_number)}) is done. Tell us how it went: pick 1 to 5 stars and add a note if you like. It takes a minute and the crew reads it.`], cta: ['Review your job', v.url ?? '/account'] }),
  client_birthday_code: (v, b) => simple({ kind: 'client', v, b, subject: `Happy birthday: ${s(v.percent)}% off your next job`, preheader: `Your own code, good until ${s(v.until)}.`, heading: 'Happy birthday from CleanGuys',
    lines: [`Here is ${s(v.percent)}% off your next job. The code is yours, works once and is good until ${s(v.until)}. Add it to your quote before you sign. The larger of this and your rewards discount applies.`], rows: rowsOf([['Code', v.code], ['Good until', v.until]]), cta: ['Ask for a quote', '/account/request'] }),
  client_gift_card: (v, b) => simple({ kind: 'client', v, b, subject: s(v.from) && s(v.from) !== 'CleanGuys' ? `${s(v.from).slice(0, 40)} sent you a CleanGuys gift card` : 'A CleanGuys gift card for you', preheader: `${s(v.amount)} toward a clean home. It never expires.`, heading: 'A gift card for you',
    lines: [`${s(v.from) === 'CleanGuys' ? 'We' : s(v.from, 'Someone')} sent you a gift card of ${s(v.amount)}.`, ...(s(v.message) ? [`"${s(v.message)}"`] : [])], rows: rowsOf([['Your code', v.code], ['Amount', v.amount]]), cta: ['Ask for a quote', '/quote'],
    after: ['Keep this email: the code is the gift card. Type it on your quote after you sign, or on your invoice. Use it all at once or a part at a time. It never expires.'] }),
  client_gift_card_bought: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys gift card order', preheader: `${s(v.amount)} for ${s(v.to)}. Thank you.`, heading: 'Thank you for your order',
    lines: ['Your gift card is paid. The person it is for gets it by email with the code.'], rows: rowsOf([['Amount', v.amount], ['For', v.to], ['Emailed on', v.on], ['Reference', v.number]]), after: ['HST is charged when the card is used, so there is none on this receipt. Something to change? Reply to this email.'] }),
  client_referral_earned: (v, b) => simple({ kind: 'client', v, b, subject: `Thank you: ${s(v.amount)} off your next job`, preheader: 'A friend you sent us had their first job.', heading: 'Thank you for sending a friend',
    lines: [`A friend you sent us had their first job. Here is ${s(v.amount)} off your next one. The code is yours, works once and is good until ${s(v.until)}. One discount is used on a quote: the larger one.`], rows: rowsOf([['Code', v.code], ['Good until', v.until]]), cta: ['Ask for a quote', '/account/request'] }),
  client_season_reminder: (v, b) => simple({ kind: 'client', v, b, subject: `Time for your ${s(v.service, 'yearly service').toLowerCase()}?`, preheader: `Your last one was in ${s(v.last, 'last year')}.`, heading: `${s(v.service, 'Your yearly service')} season`,
    lines: [`We last did your ${s(v.service, 'job').toLowerCase()} in ${s(v.last, 'last year')}. Now is a good time for the next one.`, 'The link opens a request with your address filled in. Check it and send it, and we reply with a quote.'], cta: ['Ask for a quote', v.url ?? '/quote'] }),
  // 0170: the words come from the kit (greetingWords). Without a code it is the greeting alone, and a day of remembrance has no button.
  holiday_greeting: (v, b) => {
    const code = s(v.code);
    return simple({ kind: 'client', v, b, subject: s(v.greeting, 'A holiday greeting from CleanGuys'), preheader: code ? `${s(v.saves)}, good until ${s(v.until)}.` : s(v.message).slice(0, 90), heading: s(v.greeting, 'A holiday greeting'),
      lines: [s(v.message), ...(code ? [`Here is a small thank you for your next job: ${s(v.saves)}. The code works once, and the larger of this and any other discount applies.`] : [])],
      rows: code ? rowsOf([['Code', code], ['Good until', v.until]]) : undefined, cta: v.solemn === true ? undefined : code ? ['Ask for a quote', '/quote'] : ['Visit CleanGuys', '/'] });
  },
  client_problem_received: (v, b) => simple({ kind: 'client', v, b, subject: `We got your report on job ${s(v.job_number)}`, preheader: v.running === true ? 'Our dispatch team has it now.' : 'Our dispatch team looks at it now and answers by email.', heading: 'We got your report',
    lines: [v.running === true ? 'We are sorry something is not right. Our dispatch team has your report while the crew is at work. If anyone is hurt or in danger, call 911 first. If it cannot wait, call us: our number is below.' : 'We are sorry something is not right. Our dispatch team looks at it and answers you by email within one business day.', ...(s(v.body) ? [`You told us: "${s(v.body)}"`] : [])], rows: rowsOf([['Job', v.job_number], ['Photos', Number(v.photos) > 0 ? v.photos : '']]), cta: ['See your job', '/account'],
    after: ['Want to add something? Reply to this email.'] }),
  client_problem_answered: (v, b) => simple({ kind: 'client', v, b, subject: `Our answer on job ${s(v.job_number)}`, preheader: s(v.answer).slice(0, 90) || 'We looked at your report.', heading: 'Our answer to your report',
    lines: [`We looked at what you told us about job ${s(v.job_number)}.`, s(v.answer, 'Reply to this email and we will explain.')], cta: ['See your job', '/account'], after: ['Not settled yet? Reply to this email and we will keep at it.'] }),
  client_chat_reply: (v, b) => v.hold ? simple({ kind: 'client', v, b, subject: 'We have your chat message', preheader: 'A person from our team answers you by email.', heading: 'We have your message',
    lines: ['Thank you for waiting in our chat. Your message is with our team and we have not forgotten it. The answer comes to this address.', 'Reply to this email if you want to add something.'], cta: ['Open the chat', '/'] })
  : simple({ kind: 'client', v, b, subject: 'A reply to your chat with CleanGuys', preheader: 'We answered the message you left in the chat.', heading: 'We replied to your chat',
    lines: ['You left the chat before we could answer. Here is our reply:', s(v.message), 'Reply to this email, or open the site in the same browser to keep talking in the chat.'], cta: ['Open the chat', '/'] }),
  client_lead_reply: (v, b) => simple({ kind: 'client', v, b, subject: v.job_id ? `Your job ${s(v.job_number)}` : `Your message to ${b.name}`, preheader: 'Here is our answer.', heading: v.job_id ? `About your job ${s(v.job_number)}` : 'We answered your message',
    lines: [s(v.message), 'Reply to this email if you have another question.'], cta: v.job_id ? ['See your job', `/account/jobs/${s(v.job_id)}`] : ['Ask for a free quote', '/quote'] }),
  client_tip_thanks: (v, b) => simple({ kind: 'client', v, b, subject: 'Thanks for your tip', preheader: `Your ${s(v.amount)} tip goes to the people who did your job.`, heading: 'Thank you for the tip',
    lines: [`Thank you. Your tip of ${s(v.amount)} on job ${s(v.job_number)} goes to the crew who did the work and the person who booked it.`], cta: ['See your job', '/account/jobs'] }),
  subcontractor_tip: (v, b) => sub({ v, b, subject: `A tip of ${s(v.amount)} on job ${s(v.job_number)}`, preheader: 'It is paid out in full with your next payouts.', heading: 'A tip for your crew',
    lines: [`The client tipped on job ${s(v.job_number)}. Your crew's share is ${s(v.amount)}, paid out in full on its own payout line. No margin or fee is taken from it.`], rows: rowsOf([['Job', v.job_number], ['Your share', v.amount]]), cta: 'See your earnings' }),
} satisfies Record<string, Template>);

Object.assign(TEMPLATES, {
  staff_expense_waiting: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'An expense waits for Finance'), preheader: `${s(v.amount)} at ${s(v.vendor, 'a shop')}.`, heading: 'An expense waits for you',
    lines: [`${s(v.name, 'A colleague')} sent an expense with its receipt.${v.own === true ? ' They paid with their own money, so it is paid back after you book it.' : ''} Look at the receipt, then book it or say why not.`], rows: rowsOf([['Amount', v.amount], ['Paid to', v.vendor], ['For', v.memo]]), cta: ['Open the expense', v.url ?? '/staff/expenses'] }),
  staff_receipts_due: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: v.finance === true ? `Receipts of ${s(v.month, 'last month')}` : `Send your receipts of ${s(v.month, 'last month')}`, preheader: 'A picture of the receipt is enough.', heading: `Receipts of ${s(v.month, 'last month')}`,
    lines: v.finance === true ? ['Every colleague is asked today to send last month\'s receipts. Look at these before you close the month.'] : [`Did you pay for anything for CleanGuys in ${s(v.month, 'the last month')}? Send a picture of each receipt. If it was your own money, Finance pays it back.`, 'Nothing to send? Then you are done.'],
    rows: v.finance === true ? rowsOf([['Booked with no receipt', v.missing], ['Subscriptions with no bill yet', v.due]]) : [], cta: [v.finance === true ? 'Open Expenses' : 'Send a receipt', v.url ?? '/staff/expenses'] }),
  staff_ledger_statement: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: `The books for ${s(v.month, 'last month')}`, preheader: `Net income ${s(v.net).replace(/^\$-/, '-$')}. GST/HST to remit ${s(v.net_tax)}.`, heading: `The books for ${s(v.month, 'last month')}`,
    lines: ['Here is last month in the books. Close the month on Accounting once the bank and Airwallex statements match, then file the GST/HST return.'],
    rows: rowsOf([['Revenue', v.revenue], ['Expenses', v.expenses], ['Net income', v.net], ['GST/HST net tax (line 109)', v.net_tax], ['Owed to companies and staff', v.owed]]), cta: ['Open Accounting', v.url ?? '/staff/accounting'] }),
} satisfies Record<string, Template>);

/** The short text sent as well for an urgent notice (email is always sent too). Signed with no business name, the
 *  shared line's rule; the link says where it goes. */
export const URGENT_TEXT: Record<string, (v: Vars, origin: string) => string> = {
  client_payment_failed: (v, o) => `Your card payment of ${s(v.amount)} did not go through, so nothing was charged. Try again here: ${safeUrl(v.pay_url ?? '/account', { origin: o } as Brand)}`,
  client_job_en_route: (v) => `Your crew for job ${s(v.job_number)} is on the way now. Please leave the gate unlocked.`,
  client_job_completed: (v, o) => `Job ${s(v.job_number)} is done. Your before and after photos are in your account: ${o}/account${s(v.tip_url) ? `. Tip your crew: ${safeUrl(v.tip_url, { origin: o } as Brand)}` : ''}`,
  client_job_cancelled_by_us: (v) => `We are sorry: we had to cancel job ${s(v.job_number)}. Everything you paid comes back the way you paid. Details are in your email.`,
  subcontractor_job_assigned: (v, o) => `Job ${s(v.job_number)}, ${s(v.service)} on ${s(v.date)}, is offered to your company. Answer here: ${safeUrl(v.url ?? '/subcontractor', { origin: o } as Brand)}`,
  subcontractor_job_removed: (v) => `Job ${s(v.job_number)}${s(v.date) ? ` on ${s(v.date)}` : ''} was taken back from your company. You do not need to go. Details are in your email.`,
  subcontractor_job_cancelled: (v) => `Job ${s(v.job_number)}${s(v.date) ? ` on ${s(v.date)}` : ''} was cancelled. You do not need to go. Details are in your email.`,
  client_balance_final: (v, o) => `Reminder: invoice ${s(v.number)} for ${s(v.amount)} is still open. Pay here: ${safeUrl(v.pay_url ?? '/account', { origin: o } as Brand)}`
};

// Booked calls (0257) and the job invite for Dispatch (0256). A client and a company read the same words; the button opens their private call page.
const callRows = (v: Vars): Row[] => rowsOf([['When', v.when], ['How long', s(v.minutes) ? `${s(v.minutes)} minutes` : ''], ['Who calls', v.with], ['Number we call', s(v.phone_end) ? `ends in ${s(v.phone_end)}` : '']]);
const callMail = (what: 'invite' | 'booked' | 'moved' | 'cancelled' | 'reminder'): Template => (v, b) => {
  const when = s(v.when, 'the time you chose');
  const o = {
    invite: { subject: 'Book a call with CleanGuys', preheader: 'Choose a time that suits you. We call you.', heading: 'Book a call with us', lines: ['Would a short call help? Choose a time that suits you and we call you then.'], cta: 'Choose a time', after: ['Prefer to write? Reply to this email.'] },
    booked: { subject: 'Your call with CleanGuys is booked', preheader: `${when}. We call you.`, heading: 'Your call is booked', lines: [`We call you on ${when}${stop(when)}`], cta: 'Move or cancel the call', after: ['You do not need to do anything. Keep your phone near you at that time.'] },
    moved: { subject: 'Your call with CleanGuys moved', preheader: `The new time is ${when}${stop(when)}`, heading: 'Your call moved', lines: [`Your call has a new time: ${when}${stop(when)}`], cta: 'Move or cancel the call', after: ['Does the new time not work? Choose another one on the page.'] },
    cancelled: { subject: 'Your call with CleanGuys is cancelled', preheader: `The call of ${when} is off.`, heading: 'Your call is cancelled', lines: [v.by_us === true ? `We are sorry: we had to cancel your call of ${when}${stop(when)}` : `Your call of ${when} is cancelled, as you asked.`, ...(v.by_us === true && s(v.reason) ? [sentence(v.reason)] : [])], cta: 'Choose another time', after: ['Is writing easier? Reply to this email.'] },
    reminder: { subject: `We call you ${when}`, preheader: 'Keep your phone near you.', heading: 'We call you soon', lines: [`We call you on ${when}${stop(when)}`], cta: 'Move or cancel the call', after: ['Is it a bad moment after all? Move the call on the page before it starts.'] }
  }[what];
  return simple({ kind: 'client', v, b, ...o, rows: what === 'invite' || what === 'cancelled' ? undefined : callRows(v), ...(what === 'cancelled' && !s(v.call_url) ? { cta: undefined, after: ['Questions? Reply to this email.'] } : { cta: [o.cta, v.call_url ?? '/contact'] as [string, unknown] }) });
};
const staffCall = (subject: string, line: string): Template => (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, subject), preheader: s(v.when), heading: subject,
    lines: [line], rows: rowsOf([['With', v.who], ['When', v.when], ['About', v.topic], ['Why', v.reason]]), cta: [s(v.kind) === 'crew' ? 'Open the company' : 'Open the lead', v.url ?? '/staff/schedule'] });
for (const who of ['client', 'subcontractor']) for (const what of ['invite', 'booked', 'moved', 'cancelled', 'reminder'] as const) TEMPLATES[`${who}_call_${what}`] = callMail(what);
Object.assign(TEMPLATES, {
  staff_call_booked: staffCall('A call was booked with you', 'You call them at this time. The To do holds it, and the number is on their page.'),
  staff_call_moved: staffCall('A call of yours moved', 'The call has a new time. The To do moved with it.'),
  staff_call_cancelled: staffCall('A call of yours is cancelled', 'This call is no longer yours to make. The time is open again.'),
  staff_call_reminder: staffCall('A call of yours is soon', 'You call them at this time. Press Done on their page after the call.'),
  staff_job_calendar: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A job for your calendar'), preheader: s(v.date), heading: v.cancelled === true ? 'A job is off your calendar' : v.moved === true ? 'A job moved' : 'A job for your calendar',
    lines: [v.cancelled === true ? `Job ${s(v.job_number)} is cancelled, or it has no crew or day any more.` : `Job ${s(v.job_number)} ${v.moved === true ? 'has a change' : 'has a crew and a day'}.`],
    rows: v.cancelled === true ? undefined : rowsOf([['Job', v.job_number], ['Service', v.service], ['Date', v.date], ['Arrival window', v.window], ['Crew', v.crew]]), cta: ['Open the job', v.url ?? '/staff/schedule'] })
} satisfies Record<string, Template>);

/** Emails that go on their own beside the kinds the kit already keeps apart (sign-in, money, papers, late, safety,
 *  summaries, marketing): the crew is on the way now. */
export const GO_ALONE: readonly string[] = ['client_job_en_route'];
/** Emails to one person that are due in the same minute go as one (kit email/combine). */
export function renderEmail(code: string, vars: Vars, brand: Brand, unsubscribeUrl?: string | null, tunable = false): { subject: string; html: string; text: string } | null {
  const t = TEMPLATES[code];
  if (!t) return null;
  const choicesUrl = (tunable || code.endsWith('_day_summary')) && !brand.partner ? brand.origin + (code.startsWith('subcontractor_') ? '/subcontractor/onboarding#notices' : '/account/settings#notices') : null;
  const part = t(vars ?? {}, brand), file = s(vars?.invite) === 'CANCEL' ? 'The attached file takes it out of your calendar.' : s(vars?.invite) ? 'The calendar invite is attached.' : '';
  const m = layout({ ...part, ...(file ? { bodyHtml: part.bodyHtml + p(file), bodyText: `${part.bodyText}\n\n${file}` } : {}), unsubscribeUrl, choicesUrl }, brand);
  const r = brand.partner ? partnerSkin(m, brand, brand.partner.color) : m;
  return { ...r, html: markTogether(r.html, code, (CATALOGUE as Record<string, { category: string }>)[code]?.category ?? 'transactional', GO_ALONE) };
}

/** A partner site's client email: the same words and layout in the company's name and colour. The CleanGuys word
 *  mark becomes the company's name and every mention of CleanGuys becomes it too (the templates name the business
 *  that sends them). */
export function partnerSkin(m: { subject: string; html: string; text: string }, brand: Brand, color: string): { subject: string; html: string; text: string } {
  const name = brand.name;
  // partner clients have no account on the platform: a button or a sentence that points at one is left out
  const acct = `${brand.origin}/account`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const noAccount = (x: string) => x.replace(/[^.>\n]*\byour account\b[^.<\n]*\.\s?/gi, '');
  const swap = (x: string) => noAccount(x.replace(/CleanGuys/g, name).replace(/Clean Guys/gi, name).replace(new RegExp(`^.*${acct}.*$`, 'gm'), '')).replace(/\n{3,}/g, '\n\n');
  const html = noAccount(m.html.replace(new RegExp(`<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td[^>]*><a href="${acct}[^"]*"[^>]*>[^<]*</a></td></tr></table>`, 'g'), ''))
    .replace(/Clean<span style="color:[^"]*;">Guys<\/span>/, `${brand.partner?.logo ? `<img src="${brand.origin}/api/wl/logo" alt="" width="40" height="40" style="display:inline-block;width:40px;height:40px;object-fit:contain;background:#ffffff;border-radius:6px;vertical-align:middle;margin-right:10px;">` : ''}${esc(name)}`)
    .replaceAll(THEME.teal, color)
    .replace(/text-transform:uppercase;/, '');
  return { subject: swap(m.subject), html: html.replace(/CleanGuys/g, esc(name)).replace(/Clean Guys/gi, esc(name)), text: swap(m.text) };
}

// Release 4 (0050, the CarmaCars release 48 port): texts that cannot go, staff access, academy reminders, disputes, the
// contractor referral, damage claims and data checks.
Object.assign(TEMPLATES, {
  staff_texts_not_sending: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: 'Texts are not sending', preheader: 'Clients get the emails only until the line has credits.', heading: 'Texts are paused',
    lines: [`The shared phone line refused a text: ${s(v.reason, 'out of text credits')}. Until it is topped up, clients get the email of each notice and no text. One text tries the line again every ${s(v.retry_minutes, '30')} minutes, and texts start again by themselves when it goes.`],
    cta: ['Open Settings', v.url ?? '/admin/settings'] }),
  staff_suspended: (v, b) => simple({ kind: 'staff', v, b, subject: 'You no longer have access to the CleanGuys portal', preheader: 'Ask for it back in one tap.', heading: 'Your portal access is suspended',
    lines: [`You have not used the staff portal for ${days(v.days, '5')} in a row, so your access is suspended. Nothing of your work is lost.`, 'To get it back, open the page below and press Ask for my access back. An Admin restores it.'],
    cta: ['Ask for my access back', v.restore_url ?? '/staff-restore'] }),
  staff_inactive_warning: (v, b) => simple({ kind: 'staff', v, b, subject: 'Your CleanGuys portal access ends soon', preheader: `Sign in within ${days(v.days_left, '2')} to keep it.`, heading: 'Sign in to keep your access',
    lines: [`You have not used the staff portal for a few days. An account that is not used for ${days(v.days, '5')} in a row is suspended. Sign in within ${days(v.days_left, '2')} and nothing changes.`],
    cta: ['Open the portal', v.url ?? '/staff'] }),
  staff_member_suspended: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A staff member was suspended'), preheader: s(v.staff_name), heading: 'A staff account was suspended',
    lines: [`${s(v.staff_name, 'A staff member')} did not use the portal for ${days(v.days, '5')} in a row and is suspended. Restore the access on Staff access when they are back.`], cta: ['Open Staff access', v.url ?? '/admin/staff-access'] }),
  staff_restore_requested: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A staff member asks for access back'), preheader: s(v.staff_name), heading: 'Access asked back',
    lines: [`${s(v.staff_name, 'A suspended staff member')} asks for portal access back.`], cta: ['Open Staff access', v.url ?? '/admin/staff-access'] }),
  staff_access_restored: (v, b) => simple({ kind: 'staff', v, b, subject: 'Your CleanGuys portal access is back', preheader: 'Sign in as before.', heading: 'Your access is back',
    lines: ['An Admin restored your access to the staff portal. Sign in as before.'], cta: ['Open the portal', v.url ?? '/staff'] }),
  staff_academy_nudge: (v, b) => simple({ kind: 'staff', v, b, subject: 'Your CleanGuys academy is waiting', preheader: `${s(v.sections_left, 'A few')} sections to go.`, heading: 'Pick up where you left off',
    lines: [`You have ${s(v.sections_left, 'a few')} academy sections to go. Each takes a few minutes and ends with a short quiz.`], cta: ['Open the academy', v.url ?? '/staff/academy'] }),
  staff_social_plan_ready: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'The social plan is ready to approve'), preheader: `${s(v.count, 'The')} posts wait for approval.`, heading: 'The social plan is ready',
    lines: [`The posts for ${s(v.month, 'next month')} are written for each channel. Read each one, edit it or write it again, then approve it. Nothing goes out unapproved.`], cta: ['Open the social plan', v.url ?? '/staff/social'] }),
  staff_dispute_opened: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A dispute was opened'), preheader: `Due ${s(v.due, 'soon')}`, heading: 'A dispute to answer',
    lines: ['The evidence pack is ready: the signed agreement, the photos, the clock record, every charge with its evidence and the notices sent. Read it, print it and send it before the due date.'],
    rows: rowsOf([['Dispute', v.number], ['Job', v.job_number], ['Amount', v.amount], ['Due', v.due]]), cta: ['Open the pack', v.url ?? '/staff/disputes'] }),
  staff_dispute_due: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A dispute answer is due'), preheader: `Due ${s(v.due, 'soon')}`, heading: 'A dispute answer is due',
    lines: [`Dispute ${s(v.number)} on job ${s(v.job_number)} is due in ${days(v.days, '1')} and is not marked as sent.`], rows: rowsOf([['Dispute', v.number], ['Job', v.job_number], ['Due', v.due]]), cta: ['Open the pack', v.url ?? '/staff/disputes'] }),
  staff_fee_evidence: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A fee waits for its evidence'), preheader: s(v.missing, 'Attach its evidence to bill it.'), heading: 'A fee waits for its evidence',
    lines: ['The fee is blocked: it is on no invoice and the client has not been told. Attach what is missing and it is released by itself.'], rows: rowsOf([['Job', v.job_number], ['Fee', v.fee], ['Amount', v.amount], ['Still needed', v.missing]]), cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_damage_claim: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A damage claim to decide'), preheader: s(v.description, 'Add its photos, then decide it.'), heading: 'A damage claim was opened',
    lines: [s(v.description, 'A damage claim was opened on a job.'), 'Add two photos, then decide who is liable.'], rows: rowsOf([['Claim', v.number], ['Job', v.job_number], ['Reported by', v.reported_by]]), cta: ['Open the job', v.url ?? '/staff/jobs'] }),
  staff_lead_open: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A lead is open to you'), preheader: s(v.why, 'Take it, then call.'), heading: 'A lead for you',
    lines: [s(v.title), s(v.why), 'The first to take it has it. Take it, then call or write.'], cta: ['Open the lead', v.url ?? '/staff/leads'] }),
  staff_crew_lead_new: (v, b) => simple({ kind: 'staff', v, b, greet: false, subject: s(v.title, 'A finder handed over a crew company'), preheader: s(v.company, 'Take it, then call them.'), heading: 'A crew company to call',
    lines: [`A finder handed over ${s(v.company, 'a crew company')}.`, 'Take it, call them, and send them the application when they want to join.'], cta: ['Open the company', v.url ?? '/staff/crew-leads'] }),
  crew_finder_invite: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys crew company page', preheader: 'Hand over crew companies and see where each one stands.', heading: 'Your crew company page',
    lines: ['Thanks for finding crew companies for us.', 'Open your page and tell us about a company that wants more work. We call them, and your page shows where each one stands.', `You earn ${s(v.fee, 'a fee')} for each company that becomes active with us.`, 'Keep this link to yourself: it is your way in.'], cta: ['Open your page', v.page_url ?? '/quote'] }),
  crew_finder_earned: (v, b) => simple({ kind: 'client', v, b, subject: `You earned ${s(v.amount, 'a fee')} with CleanGuys`, preheader: `${s(v.company, 'A company you sent')} is active.`, heading: 'A company you sent is active',
    lines: [`${s(v.company, 'A company you sent')} finished its papers and is active with us.`, `You earned ${s(v.amount, 'your fee')}. Your page shows it and the next payout.`], cta: ['See your page', v.page_url ?? '/quote'] }),
  referral_partner_invite: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys referral link', preheader: 'Share it, and earn when a client you sent has a job done.', heading: 'Your referral link',
    lines: [`Send people who need exterior cleaning to CleanGuys with your own link. You earn ${s(v.percent, 'a share')} of each new client's job before tax, once the job is done and paid.`, 'Someone calling instead? They can give us your code. Your private page shows who came, in numbers only, and what you earned. Keep its link to yourself.'],
    rows: rowsOf([['Your code', v.code], ['Your link', v.share_url]]), cta: ['Open my page', v.page_url ?? '/quote'] }),
  referral_partner_earned: (v, b) => simple({ kind: 'client', v, b, subject: `You earned ${s(v.amount, 'a commission')} with CleanGuys`, preheader: 'A job from a client you sent is done and paid.', heading: 'You earned a commission',
    lines: ['A job from a client you sent is done and paid. Thank you for the referral.', 'We prepare the payout and send it to you. If the client is refunded, the commission on that money is taken back.'],
    rows: rowsOf([['Service', v.service], ['Commission', v.amount]]), cta: ['See my page', v.page_url ?? '/quote'] }),
  subcontractor_referral_invite: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys subcontractor application, filled in', preheader: 'Your details are already in. It takes two minutes.', heading: 'Work with CleanGuys as a crew',
    lines: ['Thanks for getting in touch. It sounds like you run a crew and are looking for work, so here is our subcontractor application with your details already filled in.', 'Tick your services and areas, send it, and our dispatch team answers within two business days.'],
    cta: ['Open my application', v.apply_url ?? '/become-a-subcontractor'] }),
  subcontractor_damage_claim: (v, b) => sub({ v, b, subject: `Damage claim ${s(v.claim_number)} on job ${s(v.job_number)}`, preheader: 'Read the outcome and reply if you see it differently.', heading: 'A damage claim on your job',
    lines: [`A damage claim on job ${s(v.job_number)} was decided as your company's responsibility.`, s(v.resolution), 'If you see it differently, reply to this email within 5 days with your photos.'].filter(Boolean),
    rows: rowsOf([['Claim', v.claim_number], ['Job', v.job_number], ['Amount', v.amount]]), cta: 'Open the job' }),
  subcontractor_fix_details: (v, b) => sub({ v, b, subject: 'Details to fix on your CleanGuys company record', preheader: 'It takes a few minutes in the portal.', heading: 'Please fix these details',
    lines: ['Our team found details on your company record that need fixing. Until they are fixed, some job offers may not reach you.', s(v.items)].filter(Boolean), cta: 'Open the portal' }),
  client_fix_details: (v, b) => simple({ kind: 'client', v, b, subject: 'Details to check before your CleanGuys job', preheader: 'A quick check so the crew can reach you on the day.', heading: 'Please check these details',
    lines: ['Before your job, our team found details on your account to check. Please update them, or reply to this email if they are right.', s(v.items)].filter(Boolean), cta: ['Open my account', v.url ?? '/account'] }),
} satisfies Record<string, Template>);

// The Admin's daily email (0063, kit sql/admin-email-quiet.sql.tmpl): the staff emails held back since the last one, one
// line per kind with how many more like it. vars: lines [{line, more}], count.
Object.assign(TEMPLATES, {
  admin_digest: (v, b) => {
    const items = Array.isArray(v.items) ? (v.items as Array<{ line?: unknown; more?: unknown }>) : [];
    const n = Number(v.count ?? items.length) || 0;
    return simple({ kind: 'staff', v, b, subject: `Your CleanGuys daily summary: ${n} ${n === 1 ? 'update' : 'updates'}`, preheader: 'Nothing here needed you at once.', heading: 'Your daily summary',
      lines: [`${n} ${n === 1 ? 'update' : 'updates'} since the last summary. Nothing here needed you at once.`, ...items.map((i) => `${s(i.line)}${Number(i.more) > 0 ? ` (and ${Number(i.more)} more like it)` : ''}`),
        'Choose which emails come at once under Settings, Emails to you.'],
      cta: ['Open the Admin portal', v.url ?? '/admin'] });
  }
} satisfies Record<string, Template>);
