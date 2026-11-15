// Every email CleanGuys sends, by catalogue code (app.notification_catalogue). Each returns its parts; the theme lays
// them out. Variables come from the database row; anything a person typed is escaped.
// from CarmaCars emails/src/emails: renter_* became client_*, booking request became quote request.
import { defineTemplates } from '@almash/kit/email';
import { button, esc, facts, layout, p, safeUrl, type Brand, type Part } from './theme';

// Every template declares its category: the category picks the provider (client, account and staff mail through
// Amazon SES; marketing through Resend only). The same categories are in app.notification_catalogue; a test holds
// the two lists equal.
export const CATALOGUE = defineTemplates({
  account_password_reset: { category: 'account', subject: 'Reset your CleanGuys password' },
  account_sign_in_link: { category: 'account', subject: 'Your CleanGuys sign-in link' },
  account_security_notice: { category: 'account', subject: 'A change to your CleanGuys account' },
  client_account_created: { category: 'transactional', subject: 'Welcome to CleanGuys' },
  client_continue_request: { category: 'transactional', subject: 'Finish your CleanGuys quote request' },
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
  crew_company_approved: { category: 'transactional', subject: 'Your crew company is approved on CleanGuys' },
  client_quote_reminder: { category: 'transactional', subject: 'Your CleanGuys quote ends soon' },
  client_quote_expired: { category: 'transactional', subject: 'Your CleanGuys quote has ended' },
  client_quote_withdrawn: { category: 'transactional', subject: 'Your CleanGuys quote was withdrawn' },
  client_agreement_signed: { category: 'transactional', subject: 'Your CleanGuys service agreement is signed' },
  client_booking_confirmed: { category: 'transactional', subject: 'You are booked with CleanGuys' },
  client_payment_receipt: { category: 'transactional', subject: 'Your CleanGuys receipt' },
  client_payment_failed: { category: 'transactional', subject: 'Your card did not go through' },
  client_refund_issued: { category: 'transactional', subject: 'Your CleanGuys refund is on its way' },
  client_extra_charge: { category: 'transactional', subject: 'A charge was added to your CleanGuys job' },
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
  staff_approval_needed: { category: 'staff', subject: 'A refund waits for approval' },
  staff_change_request: { category: 'staff', subject: 'A client asks for a change' },
  staff_cancellation_received: { category: 'staff', subject: 'A client cancelled a job' },
  staff_digest_morning: { category: 'staff', subject: 'Your CleanGuys morning digest' }
});

type Vars = Record<string, unknown>;
const s = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : fallback);
const hello = (v: Vars) => (s(v.first_name) ? `Hi ${esc(s(v.first_name))},` : 'Hi,');
const helloText = (v: Vars) => (s(v.first_name) ? `Hi ${s(v.first_name)},` : 'Hi,');

type Template = (v: Vars, b: Brand) => Part;
export const TEMPLATES: Record<string, Template> = {
  account_password_reset: (v, b) => {
    const url = safeUrl(v.link, b);
    return { kind: 'account', subject: 'Reset your CleanGuys password', preheader: 'Use this link to choose a new password. It works once.', heading: 'Choose a new password',
      bodyHtml: p(hello(v)) + p('Use the button to choose a new password for your CleanGuys account. The link works once and stays valid for one hour.') + button('Choose a new password', url) + p('If you did not ask for this, you can ignore this email. Your password stays the same.'),
      bodyText: `${helloText(v)}\n\nChoose a new password for your CleanGuys account. The link works once and stays valid for one hour:\n${url}\n\nIf you did not ask for this, you can ignore this email. Your password stays the same.` };
  },
  account_sign_in_link: (v, b) => {
    const url = safeUrl(v.link, b);
    return { kind: 'account', subject: 'Your CleanGuys sign-in link', preheader: 'One tap to sign in. The link works once.', heading: 'Sign in to CleanGuys',
      bodyHtml: p(hello(v)) + p('Use the button to sign in. The link works once and stays valid for 15 minutes.') + button('Sign in', url) + p('If you did not ask for this, you can ignore this email.'),
      bodyText: `${helloText(v)}\n\nSign in to CleanGuys. The link works once and stays valid for 15 minutes:\n${url}\n\nIf you did not ask for this, you can ignore this email.` };
  },
  account_security_notice: (v, b) => {
    const what = s(v.change, 'Your sign-in details changed');
    return { kind: 'account', subject: 'A change to your CleanGuys account', preheader: what, heading: 'Your account was changed',
      bodyHtml: p(hello(v)) + p(`${esc(what)}.`) + p(`If this was you, there is nothing to do. If it was not, reply to this email or call us at once so we can secure your account.`) + button('Review your account', safeUrl('/account/settings', b)),
      bodyText: `${helloText(v)}\n\n${what}.\n\nIf this was you, there is nothing to do. If it was not, reply to this email or call us at once so we can secure your account.\n${b.origin}/account/settings` };
  },
  client_account_created: (v, b) => ({ kind: 'client', subject: 'Welcome to CleanGuys', preheader: 'Your account is ready. See your requests and jobs in one place.', heading: 'Your account is ready',
    bodyHtml: p(hello(v)) + p('Welcome to CleanGuys. Your account keeps your quote requests, booked jobs, photos and invoices in one place.') + button('Open your account', safeUrl('/account', b)) + p('Need a quote for another service? Ask from your account in under a minute.'),
    bodyText: `${helloText(v)}\n\nWelcome to CleanGuys. Your account keeps your quote requests, booked jobs, photos and invoices in one place.\n${b.origin}/account\n\nNeed a quote for another service? Ask from your account in under a minute.` }),
  client_continue_request: (v, b) => {
    const url = safeUrl(v.link ?? '/quote', b);
    return { kind: 'client', subject: 'Finish your CleanGuys quote request', preheader: 'Your details are saved. Two more answers and we can quote.', heading: 'Pick up where you left off',
      bodyHtml: p(hello(v)) + p(`You started a quote request${s(v.service) ? ` for ${esc(s(v.service))}` : ''}. What you typed is saved, so it takes a minute to finish.`) + button('Finish my request', url) + p('Prefer to talk? Reply to this email and we will call you.'),
      bodyText: `${helloText(v)}\n\nYou started a quote request${s(v.service) ? ` for ${s(v.service)}` : ''}. What you typed is saved, so it takes a minute to finish:\n${url}\n\nPrefer to talk? Reply to this email and we will call you.` };
  },
  client_request_received: (v, b) => {
    const url = safeUrl(v.request_url, b);
    const out = v.in_service_area === false;
    const next = out
      ? 'Your address looks to be outside the area our crews cover today. We saved your request and will contact you if we can help.'
      : 'A member of our team reviews every request. You will get your quote by email within one business day, often the same day.';
    return { kind: 'client', subject: `We got your quote request ${s(v.number)}`, preheader: out ? 'Saved. Your address is outside our area today.' : 'Your quote is on its way within one business day.', heading: 'We got your request',
      bodyHtml: p(hello(v)) + p(`Thanks for asking CleanGuys for a quote.`) + facts([['Request', s(v.number)], ['Service', s(v.service)], ...(s(v.area) ? [['Area', s(v.area)] as [string, string]] : [])]) + p(esc(next)) + button('See your request', url) + p('Have photos or details to add? Reply to this email and we will attach them to your request.'),
      bodyText: `${helloText(v)}\n\nThanks for asking CleanGuys for a quote.\n\nRequest: ${s(v.number)}\nService: ${s(v.service)}${s(v.area) ? `\nArea: ${s(v.area)}` : ''}\n\n${next}\n\nSee your request: ${url}\n\nHave photos or details to add? Reply to this email and we will attach them to your request.` };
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
    return { kind: 'staff', subject: s(v.title, 'New quote request'), preheader: 'Open it and take it. First reply within the hour.', heading: s(v.title, 'New quote request'),
      bodyHtml: (s(v.number) ? facts([['Request', s(v.number)], ['Service', s(v.service)], ['Area', s(v.area, v.in_service_area === false ? 'Outside the service area' : 'Not given')]]) : '') + p('Take it in the staff portal and reply within the hour.') + button('Open the lead', url),
      bodyText: `${s(v.number) ? `Request: ${s(v.number)}\nService: ${s(v.service)}\nArea: ${s(v.area, v.in_service_area === false ? 'Outside the service area' : 'Not given')}\n\n` : ''}Take it in the staff portal and reply within the hour:\n${url}` };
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
    const rows: Array<[string, string]> = [...(s(v.number) ? [['Quote', s(v.number)] as [string, string]] : []), ['Service', s(v.service, 'Exterior cleaning')], ['Total with HST', s(v.amount)], ...(s(v.deposit) ? [['Deposit to book', s(v.deposit)] as [string, string]] : []), ...(s(v.valid_until) ? [['Good until', s(v.valid_until)] as [string, string]] : [])];
    return { kind: 'client', subject: 'Your CleanGuys quote is ready', preheader: `${s(v.amount)} for ${s(v.service, 'your job')}. Book it from your account.`, heading: 'Your quote is ready',
      bodyHtml: p(hello(v)) + p('Thanks for waiting. Here is your quote.') + facts(rows) + button('See and book your quote', safeUrl(v.quote_url ?? '/account', b)) + p('Pick your date, sign online and you are booked. Questions about the price or the date? Reply to this email and we will help.'),
      bodyText: `${helloText(v)}\n\nThanks for waiting. Here is your quote.\n${rows.map(([k, x]) => `${k}: ${x}`).join('\n')}\n\nSee and book it: ${safeUrl(v.quote_url ?? '/account', b)}\n\nPick your date, sign online and you are booked. Questions about the price or the date? Reply to this email and we will help.` };
  },
  client_job_scheduled: (v, b) => {
    const rows: Array<[string, string]> = [['Job', s(v.job_number)], ['Service', s(v.service, 'Exterior cleaning')], ['Date', s(v.date, 'We will confirm the date')], ...(s(v.window) ? [['Arrival window', s(v.window)] as [string, string]] : [])];
    return { kind: 'client', subject: 'Your CleanGuys job is booked', preheader: s(v.date) ? `Your crew comes on ${s(v.date)}.` : 'A crew is assigned to your job.', heading: 'Your job is booked',
      bodyHtml: p(hello(v)) + p('A CleanGuys crew is assigned to your job.') + facts(rows) + p('Please leave gates unlocked and move cars, furniture and planters away from the areas we clean.') + button('See your job', safeUrl('/account/jobs', b)),
      bodyText: `${helloText(v)}\n\nA CleanGuys crew is assigned to your job.\n${rows.map(([k, x]) => `${k}: ${x}`).join('\n')}\n\nPlease leave gates unlocked and move cars, furniture and planters away from the areas we clean.\n${b.origin}/account/jobs` };
  },
  client_job_reminder: (v, b) => ({ kind: 'client', subject: 'Your CleanGuys crew comes tomorrow', preheader: `${s(v.date, 'Tomorrow')}${s(v.window) ? `, ${s(v.window)}` : ''}.`, heading: 'See you tomorrow',
    bodyHtml: p(hello(v)) + p(`Your CleanGuys crew comes tomorrow, ${esc(s(v.date))}${s(v.window) ? `, between ${esc(s(v.window))}` : ''}.`) + p('Please leave gates unlocked and clear the areas we clean. You do not need to be home.') + button('See your job', safeUrl('/account/jobs', b)) + p('Need to change the date? Reply to this email today.'),
    bodyText: `${helloText(v)}\n\nYour CleanGuys crew comes tomorrow, ${s(v.date)}${s(v.window) ? `, between ${s(v.window)}` : ''}.\n\nPlease leave gates unlocked and clear the areas we clean. You do not need to be home.\n${b.origin}/account/jobs\n\nNeed to change the date? Reply to this email today.` }),
  client_job_en_route: (v, b) => ({ kind: 'client', subject: 'Your CleanGuys crew is on the way', preheader: `Job ${s(v.job_number)}: the crew is heading to you now.`, heading: 'Your crew is on the way',
    bodyHtml: p(hello(v)) + p(`The crew for job ${esc(s(v.job_number))} is on the way to you now.`) + button('Follow your job', safeUrl('/account/jobs', b)),
    bodyText: `${helloText(v)}\n\nThe crew for job ${s(v.job_number)} is on the way to you now.\n${b.origin}/account/jobs` }),
  client_job_started: (v, b) => ({ kind: 'client', subject: 'Your CleanGuys crew has started', preheader: `Job ${s(v.job_number)} is under way.`, heading: 'Work has started',
    bodyHtml: p(hello(v)) + p(`The crew has arrived and started job ${esc(s(v.job_number))}. We will email you when it is done, with the photos.`) + button('Follow your job', safeUrl('/account/jobs', b)),
    bodyText: `${helloText(v)}\n\nThe crew has arrived and started job ${s(v.job_number)}. We will email you when it is done, with the photos.\n${b.origin}/account/jobs` }),
  client_job_completed: (v, b) => ({ kind: 'client', subject: 'Your CleanGuys job is done', preheader: `Job ${s(v.job_number)} is finished. Tell us how we did.`, heading: 'All done',
    bodyHtml: p(hello(v)) + p(`Job ${esc(s(v.job_number))} is finished. The before and after photos are in your account.`) + button('See the photos', safeUrl('/account/jobs', b)) + p('How did we do? Reply with a line or two: every review helps a neighbour choose. If anything was missed, reply and we will make it right.'),
    bodyText: `${helloText(v)}\n\nJob ${s(v.job_number)} is finished. The before and after photos are in your account:\n${b.origin}/account/jobs\n\nHow did we do? Reply with a line or two: every review helps a neighbour choose. If anything was missed, reply and we will make it right.` }),
  client_invoice_ready: (v, b) => {
    const rows: Array<[string, string]> = [...(s(v.number) ? [['Invoice', s(v.number)] as [string, string]] : []), ['Amount', s(v.amount)], ...(s(v.job_number) ? [['Job', s(v.job_number)] as [string, string]] : []), ...(s(v.due) ? [['Due', s(v.due)] as [string, string]] : [])];
    return { kind: 'client', subject: 'Your CleanGuys invoice', preheader: `${s(v.amount)}${s(v.due) ? `, due ${s(v.due)}` : ''}. Pay it from your account.`, heading: 'Your invoice',
      bodyHtml: p(hello(v)) + p('Thanks for choosing CleanGuys. Here is your invoice.') + facts(rows) + button('Pay your invoice', safeUrl(v.pay_url ?? '/account/history', b)) + p('Questions about it? Reply to this email.'),
      bodyText: `${helloText(v)}\n\nThanks for choosing CleanGuys. Here is your invoice.\n${rows.map(([k, x]) => `${k}: ${x}`).join('\n')}\n\nPay it: ${safeUrl(v.pay_url ?? '/account/history', b)}\n\nQuestions about it? Reply to this email.` };
  },
  crew_company_approved: (v, b) => ({ kind: 'client', subject: 'Your crew company is approved on CleanGuys', preheader: 'Sign in to see the jobs offered to your crew.', heading: 'Welcome to the CleanGuys crews',
    bodyHtml: p(`Hi${s(v.name) ? ` ${esc(s(v.name))}` : ''},`) + p('Your crew company is approved. Jobs in your area are offered to you in the crew portal, with the address, the work and your payout.') + button('Open the crew portal', safeUrl('/fleet', b)),
    bodyText: `Hi${s(v.name) ? ` ${s(v.name)}` : ''},\n\nYour crew company is approved. Jobs in your area are offered to you in the crew portal, with the address, the work and your payout.\n${b.origin}/fleet` }),
  client_invoice_paid: (v, b) => ({ kind: 'client', subject: 'Payment received, thank you', preheader: `${s(v.amount)} received${s(v.job_number) ? ` for job ${s(v.job_number)}` : ''}.`, heading: 'Payment received',
    bodyHtml: p(hello(v)) + p('Thank you. We received your payment.') + facts([['Amount', s(v.amount)], ...(s(v.job_number) ? [['Job', s(v.job_number)] as [string, string]] : []), ['Paid', s(v.paid_on, 'Today')]]) + button('See your invoices', safeUrl('/account/history', b)),
    bodyText: `${helloText(v)}\n\nThank you. We received your payment of ${s(v.amount)}${s(v.job_number) ? ` for job ${s(v.job_number)}` : ''}.\n${b.origin}/account/history` }),
};

// R2 (0032, 0033): quotes, bookings, payments, changes and the digest. One shape for most of them: a greeting,
// a few lines, the facts, a button. Text and HTML say the same thing.
type Row = [string, string];
const rowsOf = (list: Array<[string, unknown]>): Row[] => list.filter(([, x]) => s(x)).map(([k, x]) => [k, s(x)]);
function simple(o: { kind: Part['kind']; subject: string; preheader: string; heading: string; v: Vars; b: Brand; lines: string[]; rows?: Row[]; cta?: [string, unknown]; after?: string[]; greet?: boolean }): Part {
  const url = o.cta ? safeUrl(o.cta[1], o.b) : '';
  const greet = o.greet === false ? [] : [hello(o.v)];
  const greetText = o.greet === false ? [] : [helloText(o.v)];
  return { kind: o.kind, subject: o.subject, preheader: o.preheader, heading: o.heading,
    bodyHtml: [...greet, ...o.lines.map(esc)].map(p).join('') + (o.rows?.length ? facts(o.rows) : '') + (o.cta ? button(o.cta[0], url) : '') + (o.after ?? []).map((x) => p(esc(x))).join(''),
    bodyText: [...greetText, ...o.lines, ...(o.rows?.length ? [o.rows.map(([k, x]) => `${k}: ${x}`).join('\n')] : []), ...(o.cta ? [`${o.cta[0]}: ${url}`] : []), ...(o.after ?? [])].join('\n\n') };
}
const changeWhat = (v: Vars) => (s(v.kind) === 'add_hours' ? `${s(v.hours, 'More')} added hours` : `a new date${s(v.date) ? `, ${s(v.date)}` : ''}`);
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
  client_quote_expired: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys quote has ended', preheader: 'Still interested? We can send a fresh quote today.', heading: 'Your quote has ended',
    lines: [`Your quote ${s(v.number)} for ${s(v.service, 'your job')} has passed its date, so we closed it.`, 'Still want the work done? Reply to this email or ask again online and we will send a fresh quote, usually the same day.'],
    cta: ['Ask for a new quote', '/quote'] }),
  client_quote_withdrawn: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys quote was withdrawn', preheader: `Quote ${s(v.number)} is no longer open.`, heading: 'Your quote was withdrawn',
    lines: [`We withdrew quote ${s(v.number)} for ${s(v.service, 'your job')}.${s(v.reason) ? ` ${s(v.reason)}` : ''}`, 'A member of our team will be in touch with the next step. Questions? Reply to this email.'] }),
  client_agreement_signed: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys service agreement is signed', preheader: s(v.deposit) ? `One step left: pay the ${s(v.deposit)} deposit.` : 'Thank you. Your job is booked.', heading: 'Agreement signed',
    lines: [`Thank you for signing the service agreement for quote ${s(v.number)}. A copy is in your account.`, ...(s(v.deposit) ? [`One step left: pay the ${s(v.deposit)} deposit and your job is booked.`] : ['Your job is booked. We email you when your crew and arrival window are set.'])],
    cta: s(v.deposit) ? ['Pay the deposit', v.quote_url] : ['See your quote', v.quote_url ?? '/account'] }),
  client_booking_confirmed: (v, b) => simple({ kind: 'client', v, b, subject: 'You are booked with CleanGuys', preheader: `Job ${s(v.job_number)} is booked. We confirm your crew next.`, heading: 'You are booked',
    lines: ['Thank you for choosing CleanGuys. Your job is booked and our dispatch team is lining up your crew.'],
    rows: rowsOf([['Job', v.job_number], ['Service', v.service], ['Date asked', v.date], ['Total with HST', v.total], ['Deposit paid', v.deposit]]),
    cta: ['See your job', '/account'], after: ['You get an email with your crew and arrival window before the day. Need to change something? You can ask from your account.'] }),
  client_payment_receipt: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys receipt', preheader: `${s(v.amount)} received. Thank you.`, heading: 'Payment received',
    lines: ['Thank you. Here is your receipt.'], rows: rowsOf([['Amount', v.amount], ['For', v.what], ['Reference', v.reference], ['Job', v.job_number], ['Card', v.card]]), cta: ['See your account', '/account'] }),
  client_payment_failed: (v, b) => simple({ kind: 'client', v, b, subject: 'Your card did not go through', preheader: 'Nothing was charged. Try again with the link inside.', heading: 'Your card did not go through',
    lines: [`Your payment of ${s(v.amount)} for ${s(v.reference)} did not go through, so nothing was charged.`, 'Try again with the same card or another one. If your bank asks you to confirm, approve it in your banking app first.'],
    cta: ['Try again', v.pay_url ?? '/account'], after: ['Stuck? Reply to this email and we will sort it out with you.'] }),
  client_refund_issued: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys refund is on its way', preheader: `${s(v.amount)} is on its way back to your card.`, heading: 'Your refund is on its way',
    lines: [`We sent ${s(v.amount)} back to your card${s(v.card) ? ` ending in ${s(v.card)}` : ''}. Banks usually show it within 5 to 10 business days.`], rows: rowsOf([['Amount', v.amount], ['Reference', v.reference]]) }),
  client_extra_charge: (v, b) => simple({ kind: 'client', v, b, subject: 'A charge was added to your CleanGuys job', preheader: `${s(v.label)}: ${s(v.amount)} with HST.`, heading: 'A charge was added',
    lines: [`As agreed, we added this to job ${s(v.job_number)}.`, v.later === true || v.later === 'true' ? 'It is included in your final invoice.' : 'Your invoice for it follows by email.'],
    rows: rowsOf([['For', v.label], ['Amount with HST', v.amount]]), cta: ['See your job', '/account'], after: ['Something not right? Reply to this email and we will look at it right away.'] }),
  client_change_received: (v, b) => simple({ kind: 'client', v, b, subject: 'We got your change request', preheader: `You asked for ${changeWhat(v)} on job ${s(v.job_number)}.`, heading: 'We got your request',
    lines: [`You asked for ${changeWhat(v)} on job ${s(v.job_number)}. Our dispatch team answers within one business day, usually sooner.`], cta: ['See your job', '/account'] }),
  client_change_approved: (v, b) => simple({ kind: 'client', v, b, subject: 'Your change is approved', preheader: `Job ${s(v.job_number)}: ${changeWhat(v)} is approved.`, heading: 'Your change is approved',
    lines: [`Good news: ${changeWhat(v)} on job ${s(v.job_number)} is approved.`, ...(s(v.amount) ? [`The added time is ${s(v.amount)} with HST, on your final invoice.`] : []), ...(s(v.answer) ? [s(v.answer)] : [])], cta: ['See your job', '/account'] }),
  client_change_declined: (v, b) => simple({ kind: 'client', v, b, subject: 'About your change request', preheader: `We could not make that change on job ${s(v.job_number)}.`, heading: 'About your change request',
    lines: [`We could not approve ${changeWhat(v)} on job ${s(v.job_number)}.`, ...(s(v.answer) ? [s(v.answer)] : []), 'Your booking stays as it was. Reply to this email and we will find something that works.'], cta: ['See your job', '/account'] }),
  client_job_cancelled: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys job is cancelled', preheader: `Job ${s(v.job_number)} is cancelled.`, heading: 'Your job is cancelled',
    lines: [`Job ${s(v.job_number)} for ${s(v.service, 'your service')} is cancelled.`, s(v.refund) ? `We are sending ${s(v.refund)} back to your card. You get an email when it is on its way.` : 'There is nothing to refund on this job.',
      ...(s(v.fee) ? [`As set out in your service agreement, ${s(v.fee)} of your deposit is kept for the late cancellation.`] : [])],
    cta: ['Book another date', '/quote'], after: ['We hope to see you again soon.'] }),
  client_job_cancelled_by_us: (v, b) => simple({ kind: 'client', v, b, subject: 'We had to cancel your CleanGuys job', preheader: `Job ${s(v.job_number)} is cancelled. Everything you paid comes back.`, heading: 'We had to cancel your job',
    lines: [`We are sorry: we had to cancel job ${s(v.job_number)} for ${s(v.service, 'your service')}.`, ...(s(v.reason) ? [s(v.reason)] : []), s(v.refund) ? `Everything you paid, ${s(v.refund)}, comes back to your card.` : 'Nothing was charged.'],
    after: ['Reply to this email and we will book you on the next free date first.'] }),
  client_balance_overdue: (v, b) => simple({ kind: 'client', v, b, subject: 'Your CleanGuys invoice is past due', preheader: `Invoice ${s(v.number)}, ${s(v.amount)}, was due ${s(v.due)}.`, heading: 'A friendly reminder',
    lines: [`Invoice ${s(v.number)} for job ${s(v.job_number)} was due on ${s(v.due)}. If you have paid in the last day or two, thank you, and please ignore this.`],
    rows: rowsOf([['Invoice', v.number], ['Amount', v.amount], ['Due', v.due]]), cta: ['Pay your invoice', v.pay_url ?? '/account'] }),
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
  }
} satisfies Record<string, Template>);

/** The short text sent as well for an urgent notice (email is always sent too). Signed with no business name, the
 *  shared line's rule; the link says where it goes. */
export const URGENT_TEXT: Record<string, (v: Vars, origin: string) => string> = {
  client_payment_failed: (v, o) => `Your card payment of ${s(v.amount)} did not go through, so nothing was charged. Try again here: ${safeUrl(v.pay_url ?? '/account', { origin: o } as Brand)}`,
  client_job_en_route: (v) => `Your crew for job ${s(v.job_number)} is on the way now. Please leave the gate unlocked.`,
  client_job_completed: (v, o) => `Job ${s(v.job_number)} is done. Your before and after photos are in your account: ${o}/account`,
  client_job_cancelled_by_us: (v) => `We are sorry: we had to cancel job ${s(v.job_number)}. Everything you paid comes back to your card. Details are in your email.`,
  client_balance_final: (v, o) => `Reminder: invoice ${s(v.number)} for ${s(v.amount)} is still open. Pay here: ${safeUrl(v.pay_url ?? '/account', { origin: o } as Brand)}`
};

export function renderEmail(code: string, vars: Vars, brand: Brand, unsubscribeUrl?: string | null): { subject: string; html: string; text: string } | null {
  const t = TEMPLATES[code];
  if (!t) return null;
  return layout({ ...t(vars ?? {}, brand), unsubscribeUrl }, brand);
}
