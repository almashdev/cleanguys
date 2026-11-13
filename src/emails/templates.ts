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
  staff_job_failed: { category: 'staff', subject: 'Scheduled task failed' }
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
    bodyText: `Task: ${s(v.job, 'task')}\nFailed: three times in a row\n\nOpen the logs to see the last runs:\n${safeUrl(v.url ?? '/admin/logs', b)}` })
};

export function renderEmail(code: string, vars: Vars, brand: Brand, unsubscribeUrl?: string | null): { subject: string; html: string; text: string } | null {
  const t = TEMPLATES[code];
  if (!t) return null;
  return layout({ ...t(vars ?? {}, brand), unsubscribeUrl }, brand);
}
