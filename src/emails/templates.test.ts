import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { joinDue } from '@almash/kit/email';
import { CATALOGUE, GO_ALONE, renderEmail, TEMPLATES, URGENT_TEXT } from './templates';
import { THEME, type Brand } from './theme';

const brand: Brand = { name: 'CleanGuys', origin: 'https://cleanguys.ca', phone: '+15550100100', email: 'hello@example.test', legalName: '', address: '', tagline: '' };
const SAMPLE = { action: 'Upload your insurance and WSIB proof', why: 'We cannot send a company to a client without both.', time: '5 minutes', bring: 'A photo or PDF of both papers', first_name: 'Dana', name: 'Dana Sample', due_on: 'January 19, 2027', note: 'The date was wrong', code: 'CGAB12CD', prize: '10% off', expires: 'December 13, 2026', quote_url: 'https://cleanguys.ca/quote?code=CGAB12CD', number: 'CG-Q-1001', service: 'Gutter Cleaning', area: 'Oakville', link: 'https://cleanguys.ca/continue?t=abc', request_url: 'https://cleanguys.ca/my-request/x', url: '/staff/leads/1', title: 'New quote request: Gutter Cleaning in Oakville', job: 'outbox', reason: 'The roof is too steep for our ladders', crew: 'Sample Crew', address: '12 Sample Street, Oakville', old_date: 'Monday, January 4', until: 'Sunday, January 3 at 6:00 p.m.', week: 'January 4 to January 10', done: '4', ahead: '3', approved: '$820.00', waiting: '$210.00', what: 'Photos within one day', from: 'February 1, 2027', fee: '12', was: '10', last: 'November 3', detail: 'db', change: 'Your password was changed', on: 'December 20, 2026', days: '7' };
// every migration that adds an email, found by itself so a new one cannot be forgotten
const DIR = new URL('../../db/migrations/', import.meta.url);
const MIGRATIONS = readdirSync(DIR).sort().map((f) => readFileSync(new URL(f, DIR), 'utf8')).filter((s) => s.includes('notification_catalogue')).join('\n');
// the codes the database may queue: every one must render
const catalogue = [...MIGRATIONS.matchAll(/^\s+\('([a-z_]+)', '(?:client|staff|account|crew)',/gm)].map((m) => m[1]!).filter((c) => c !== 'account_password_reset');   // taken out in 0209: clients have no password

describe('email templates', () => {
  it('has a template for every catalogue code, and no template without a code', () => {
    expect(Object.keys(TEMPLATES).sort()).toEqual([...catalogue].sort());
  });
  it('reads as a person would write it: one day, a window in a row, a typed reason, money taken off (almash REQ-156)', () => {
    const t = (code: string, more: Record<string, unknown>) => renderEmail(code, { ...SAMPLE, ...more }, brand)!.text;
    expect(t('staff_company_document_due', { days: 1 })).toContain('(1 day away)');
    expect(t('client_date_proposed', { window: '10:00 a.m. and 12:00 p.m.' })).toContain('Arrival window: 10:00 a.m. to 12:00 p.m.');
    expect(t('client_request_declined', { reason: 'We do not clean roofs' })).toContain('We do not clean roofs.');
    expect(t('client_request_declined', { reason: 'We do not clean roofs.' })).not.toContain('roofs..');
    expect(t('staff_subcontractor_application', { services: 'gutter-cleaning, Window washing' })).toContain('Services: Gutter cleaning, Window washing');
  });
  it('invoices to anyone, the saved card and a split payment say what happened', () => {
    const t = (code: string, more: Record<string, unknown>) => renderEmail(code, { first_name: 'Dana', amount: '$302.50', number: 'CG-I-2001', pay_url: 'https://cleanguys.ca/invoice/x', ...more }, brand)!.text;
    expect(t('client_invoice_ready', { what: 'Spring clean', auto: 'Your saved Visa 4242 is charged on February 1. You do not need to do anything.' })).toMatch(/For: Spring clean[\s\S]*Visa 4242[\s\S]*See it: /);
    expect(t('client_invoice_ready', {})).toContain('Pay it: ');
    expect(t('client_balance_overdue', { what: 'Spring clean', due: 'February 1, 2027' })).toContain('Invoice CG-I-2001, Spring clean, was due on February 1, 2027.');
    expect(t('client_payment_corrected', { kind: 'split', new_amount: '$100.00' })).toContain('$100.00 stays on invoice CG-I-2001, and we moved the rest.');
    expect(t('client_payment_failed', { saved: true, again: 'February 3', reference: 'CG-I-2001' })).toContain('once more on February 3');
    expect(t('client_payment_failed', { saved: true, reference: 'CG-I-2001' })).toContain('we do not try it again');
    expect(t('client_invoice_paid', {})).toContain('for invoice CG-I-2001');
    expect(t('staff_receipts_due', { month: 'January', finance: true, missing: 2, due: 'Hosting Co' })).toMatch(/Booked with no receipt: 2[\s\S]*Hosting Co/);
  });
  for (const code of Object.keys(TEMPLATES)) {
    it(`${code} renders in the CleanGuys theme only`, () => {
      const m = renderEmail(code, SAMPLE, brand)!;
      expect(m.subject.length).toBeGreaterThan(8);
      expect(m.subject.length).toBeLessThan(79);
      expect(m.html).toContain(THEME.teal);
      expect(m.html).toContain('Clean<span');
      expect(m.text.length).toBeGreaterThan(40);
      // no other brand, no long dash, no unfilled slot
      // (the kit's invisible content markers are comments, not something a reader sees)
      for (const body of [m.subject, m.html.replace(/<!--.*?-->/g, ''), m.text]) {
        expect(body).not.toMatch(/carma|zillions|almash|piggybank|tokenrocket|\bejar\b|\bajar\b/i);
        expect(body).not.toMatch(/[\u2014\u2013]/);
        expect(body).not.toMatch(/undefined|\[object|\{\{|NaN/);
        expect(body).not.toMatch(/\b(vehicle|rental|renter)\b/i);
      }
    });
  }
  it('a cancelled call offers another time only when one can be booked', () => {
    const t = (more: Record<string, unknown>) => renderEmail('subcontractor_call_cancelled', { ...SAMPLE, reason: null, by_us: true, when: 'Monday, January 4 at 9:15 a.m.', ...more }, brand)!;
    expect(t({ call_url: 'https://cleanguys.ca/call/x' }).text).toContain('Choose another time: https://cleanguys.ca/call/x');
    const off = t({});
    expect(off.text).toContain('we had to cancel your call'); expect(off.text + off.html).not.toMatch(/another time|\/contact"|\/call\/|application/i);
  });
  it('an email to a crew company is not one to a client', () => {
    const made = [...MIGRATIONS.matchAll(/^\s+\('(subcontractor_[a-z_]+)', '([a-z]+)',/gm)], put = /set audience = 'crew' where code in \(([^)]*)\)/.exec(MIGRATIONS)![1]!;
    expect(made.filter((m) => m[2] !== 'crew' && !put.includes(`'${m[1]}'`)).map((m) => m[1])).toEqual([]);
  });
  it('ends a sentence after a time with one full stop', () => {
    for (const code of ['subcontractor_job_moved', 'client_job_reminder', 'client_job_today', 'client_date_proposed']) {
      const m = renderEmail(code, { ...SAMPLE, window: '9:00 a.m. to 11:00 a.m.', until: '11:00 a.m.' }, brand)!;
      expect(m.text).toContain('11:00 a.m.'); expect(m.text + m.html).not.toMatch(/[ap]\.m\.\./);
    }
  });

  it('every template declares the category the database uses for it', () => {
    const local = readFileSync(new URL('../../db/migrations/0021_email_routing_local.sql', import.meta.url), 'utf8');
    expect(local).toContain("set category = 'account' where code like 'account\\_%'");
    const sql = MIGRATIONS;
    const seeded = Object.fromEntries([...sql.matchAll(/^\s+\('([a-z_]+)', '(?:client|staff|account|crew)', '([a-z]+)',/gm)].map((m) => [m[1]!, m[1]!.startsWith('account_') ? 'account' : m[2]!]));
    delete seeded.account_password_reset;
    expect(Object.fromEntries(Object.entries(CATALOGUE).map(([k, v]) => [k, v.category]))).toEqual(seeded);
    expect(Object.keys(CATALOGUE).sort()).toEqual(Object.keys(TEMPLATES).sort());
    for (const t of Object.values(CATALOGUE)) expect(t.provider).toBe('ses');
  });
  it('every urgent notice has its short text, without the business name or a long dash', () => {
    const sql = readFileSync(new URL('../../db/migrations/0033_job_money.sql', import.meta.url), 'utf8') + readFileSync(new URL('../../db/migrations/0037_subcontractors.sql', import.meta.url), 'utf8') + readFileSync(new URL('../../db/migrations/0044_scheduling.sql', import.meta.url), 'utf8');
    const urgent = [...sql.matchAll(/^\s+\('([a-z_]+)', '(?:client|crew)', 'transactional', '[^']*', '(?:[^']|'')*', true\)/gm)].map((m) => m[1]!);
    const extra = /set urgent = true where code in \(([^)]*)\)/.exec(sql)![1]!.match(/[a-z_]+/g)!;
    expect([...urgent, ...extra].sort()).toEqual(Object.keys(URGENT_TEXT).sort());
    for (const [code, f] of Object.entries(URGENT_TEXT)) {
      const t = f({ ...SAMPLE, job_number: 'CG-J-5001', amount: '$120.00', pay_url: 'https://cleanguys.ca/invoice/x' }, 'https://cleanguys.ca');
      expect(t.length, code).toBeLessThan(320);
      expect(t).not.toMatch(/cleanguys(?!\.ca)|undefined|[\u2014\u2013]/i);
    }
  });
  it('a partner site client email is in the partner brand only, its links on its own site', () => {
    const partner: Brand = { name: 'Acme Exterior', origin: 'https://acme.partners.test', phone: '+15550100171', email: 'hello@acme.example.test', legalName: 'Acme Exterior Inc.', address: 'Oakville, Ontario', tagline: '', partner: { color: '#1e40af' } };
    // every client email a partner booking can send (accounts, messages, requests, unfinished forms, new dates and prize games are the platform's own)
    for (const code of Object.keys(TEMPLATES).filter((c) => c.startsWith('client_') && !['client_account_created', 'client_continue_request', 'client_game_code', 'client_game_code_reminder', 'client_birthday_code', 'client_gift_card', 'client_gift_card_bought', 'client_referral_earned', 'client_season_reminder', 'client_message_received', 'client_request_declined', 'client_deposit_waiting', 'client_book_again', 'client_date_proposed', 'client_date_reminder', 'client_date_expired', 'client_change_expired', 'client_day_summary'].includes(c))) {
      const m = renderEmail(code, { ...SAMPLE, job_number: 'J-5001', quote_url: 'https://acme.partners.test/q/abc', pay_url: 'https://acme.partners.test/invoice/x', amount: '$90.00', total: '$508.50' }, partner)!;
      for (const body of [m.subject, m.html.replace(/<!--.*?-->/g, ''), m.text]) {
        expect(body, code).not.toMatch(/clean\s*guys|cleanguys|almash|carma/i);
        expect(body, code).not.toContain('/account');
      }
      expect(m.html, code).toContain('#1e40af');
      expect(m.html, code).not.toContain(THEME.teal);
      expect(m.html, code).toContain('Acme Exterior');
    }
  });
  it('a digest lists what was done and what waits, and one email a day links every notice (0240, 0241)', () => {
    const d = { role: 'sales', first_name: 'Dana', date: 'Friday, January 8', from: 'January 1', did: [{ label: 'New leads', value: '3' }], waits: [{ label: 'Leads with no answer yet', value: '2' }] };
    for (const c of ['staff_digest_evening', 'staff_digest_week']) { const t = renderEmail(c, d, brand)!.text; expect(t).toContain('New leads: 3'); expect(t).toContain('Leads with no answer yet: 2'); expect(t).toContain('https://cleanguys.ca/staff'); }
    expect(renderEmail('staff_digest_evening', { ...d, did: [], waits: [] }, brand)!.text).toMatch(/A quiet day[^]*Nothing waits for you/);
    const m = renderEmail('client_day_summary', { count: '2', lines: [{ title: 'Your crew <b>', url: '/account/jobs/1' }, { title: 'Away', url: 'https://evil.test/x' }] }, brand, null, true)!;
    expect(m.subject).toBe('Your CleanGuys day: 2 updates');
    expect(m.html).toContain('href="https://cleanguys.ca/account/jobs/1"'); expect(m.html).toContain('Your crew &lt;b&gt;'); expect(m.html + m.text).not.toContain('evil.test');
  });
  it('a notice the reader may change says where, every other one does not', () => {
    expect(renderEmail('client_job_reminder', SAMPLE, brand, null, true)!.text).toContain('Choose what we send you: https://cleanguys.ca/account/settings#notices');
    expect(renderEmail('subcontractor_week', SAMPLE, brand, null, true)!.html).toContain('/subcontractor/onboarding#notices');
    expect(renderEmail('client_payment_receipt', SAMPLE, brand)!.text).not.toContain('Choose what we send you');
  });
  it('a partner on Pro has its own logo in its clients\' emails, a free one its name', () => {
    const b = (logo: boolean): Brand => ({ ...brand, name: 'Acme Exterior', origin: 'https://acme.partners.test', partner: { color: '#1e40af', logo } });
    expect(renderEmail('client_request_received', SAMPLE, b(true))!.html).toContain('<img src="https://acme.partners.test/api/wl/logo"');
    expect(renderEmail('client_request_received', SAMPLE, b(false))!.html).not.toContain('/api/wl/logo');
  });
  it('the Pro emails say what was paid, until when, and nothing to pay for an included one', () => {
    const v = { ...SAMPLE, number: 'PLAN-1001', amount: '$15.00', date: 'January 24, 2027', grace: 'January 31, 2027', site_url: 'https://acme.cleanguys.ca' };
    expect(renderEmail('subcontractor_plan_on', v, brand)!.text).toMatch(/PLAN-1001[\s\S]*\$15\.00/);
    expect(renderEmail('subcontractor_plan_on', { ...v, number: '', included: 'yes' }, brand)!.text).toContain('at no charge');
    expect(renderEmail('subcontractor_plan_payment_failed', v, brand)!.text).toContain('until January 31, 2027');
  });
  it('the quote and invoice buttons open their own private pages', () => {
    expect(renderEmail('client_quote_ready', { ...SAMPLE, amount: '$508.50', quote_url: 'https://cleanguys.ca/q/abc' }, brand)!.html).toContain('https://cleanguys.ca/q/abc');
    expect(renderEmail('client_invoice_ready', { ...SAMPLE, amount: '$90.00', pay_url: 'https://cleanguys.ca/invoice/abc' }, brand)!.text).toContain('/invoice/abc');
  });
  it('the morning digest shows each role its own counts', () => {
    expect(renderEmail('staff_digest_morning', { role: 'finance', refunds: 2, overdue: 1, todos: 3 }, brand)!.text).toContain('Refunds to approve: 2');
    expect(renderEmail('staff_digest_morning', { role: 'dispatch', unscheduled: 4 }, brand)!.text).toContain('Jobs to schedule: 4');
  });
  it('escapes what a person typed', () => {
    const m = renderEmail('client_request_received', { ...SAMPLE, first_name: '<script>alert(1)</script>' }, brand)!;
    expect(m.html).not.toContain('<script>');
  });
  it('a button never links off the site', () => {
    const m = renderEmail('account_sign_in_link', { link: 'javascript:alert(1)' }, brand)!;
    expect(m.html).not.toContain('javascript:');
    const n = renderEmail('account_sign_in_link', { link: 'http://evil.example.test/x' }, brand)!;
    expect(n.html).not.toContain('evil.example.test');
  });
  it('tells an out-of-area client so in plain words', () => {
    expect(renderEmail('client_request_received', { ...SAMPLE, in_service_area: false }, brand)!.text).toContain('outside the area');
  });
  it('marketing mail carries the unsubscribe link and the mailing address', () => {
    const m = renderEmail('client_request_received', SAMPLE, { ...brand, address: '1 Test Street, Toronto' }, 'https://cleanguys.ca/api/unsubscribe?t=x')!;
    expect(m.html).toContain('Unsubscribe');
    expect(m.html).toContain('1 Test Street');
  });
  it('a holiday greeting names a code only when there is one, and a day of remembrance sells nothing', () => {
    const v = { first_name: 'Dana', greeting: 'Happy Canada Day', message: 'We wish you a great day.' };
    expect(renderEmail('holiday_greeting', { ...v, code: 'CANADADAYGIFT27', saves: '5% off, up to $50', until: 'Thu, Jul 15, 2027' }, brand)!.text).toMatch(/5% off, up to \$50[\s\S]*CANADADAYGIFT27/);
    expect(renderEmail('holiday_greeting', v, brand)!.text).not.toMatch(/code|% off/i);
    expect(renderEmail('holiday_greeting', { ...v, solemn: true }, brand)!.text).not.toMatch(/code|quote|Visit/i);
  });
  it('every email source file is covered by this test', () => {
    expect(readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).sort()).toEqual(['templates.ts', 'theme.ts']);
  });
});

describe('emails that are due together arrive as one (REQ-136)', () => {
  const due = (code: string, b = brand) => ({ to: 'dana@example.test', attempts: 0, category: (CATALOGUE as Record<string, { category: string }>)[code]!.category, ...renderEmail(code, SAMPLE, b)! });
  it('one header, one footer and both parts; sign-in, receipts and a crew on its way go alone', () => {
    const sent = joinDue(['client_request_received', 'client_quote_ready', 'account_sign_in_link', 'client_payment_receipt', ...GO_ALONE].map((c) => due(c)));
    expect(sent.map((x) => x.of.length)).toEqual([2, 1, 1, ...GO_ALONE.map(() => 1)]);
    expect(sent[0]!.row.html.split('Clean<span')).toHaveLength(2);
    expect(sent[0]!.row.html.split('</h1>')).toHaveLength(3);
  });
});
it('a yes to a day the crew lost says so, and a fee change says which jobs it counts for', () => {
  const at = (code: string, v: Record<string, unknown>) => renderEmail(code, v, brand)!.text;
  const day = { date: 'Friday, June 5', old_date: 'Monday, June 1', job_number: 'CG-J-1' };
  expect(at('client_date_expired', { ...day, taken: true })).toMatch(/Thank you for your yes[^]*still booked for Monday, June 1\. We call you/);
  expect(at('client_date_expired', day)).toMatch(/did not hear back/);
  expect(at('staff_date_answered', { ...day, result: 'clash' })).toMatch(/took another job that day/);
  expect(at('subcontractor_fee_change', { fee: '12', was: '10' })).toMatch(/also the ones that are booked already/);
});
it('a payment put right says what changed and what is left, and has no button when nothing is left to do on a partner site', () => {
  const at = (v: Record<string, unknown>, b = brand) => renderEmail('client_payment_corrected', { first_name: 'Dana', number: 'J-5001', job_number: 'J-5001', amount: '$113.00', ...v }, b)!;
  const back = at({ kind: 'take_back', left: '$113.00', pay_url: 'https://cleanguys.ca/invoice/x' }).text;
  expect(back).toContain('that money did not come in'); expect(back).toContain('See what is left: https://cleanguys.ca/invoice/x'); expect(back).not.toContain('nothing for you to do');
  expect(at({ kind: 'amount', new_amount: '$131.00' }).text).toContain('The right amount is $131.00');
  const moved = at({ kind: 'move' }, { ...brand, partner: { color: '#1e40af' } }).text;
  expect(moved).toContain('belongs somewhere else'); expect(moved).toContain('There is nothing for you to do.'); expect(moved).not.toContain('/account');
  const gone = at({ kind: 'gave_back', number: 'Q-9', job_number: null }).text;
  expect(gone).toContain('We gave you back the $113.00 you paid'); expect(gone).toContain('There is nothing for you to do.'); expect(gone).not.toContain('did not come in');
  const rest = renderEmail('client_deposit_waiting', { first_name: 'Dana', number: 'Q-9', service: 'Gutter Cleaning', deposit: '$182.50', paid: '$100.00', quote_url: 'https://cleanguys.ca/q/x' }, brand)!;
  expect(rest.subject).toBe('The rest of your CleanGuys deposit'); expect(rest.text).toContain('We have $100.00 of the deposit for Gutter Cleaning'); expect(rest.text).toContain('Left of the deposit: $182.50'); expect(rest.text).not.toContain('Open until');
  const no = renderEmail('client_etransfer_declined', { first_name: 'Dana', number: 'INV-9', job_number: 'J-5001', reason: 'The security answer was wrong.', amount: '$113.00', pay_url: 'https://cleanguys.ca/invoice/x' }, brand)!.text;
  expect(no).toContain('The security answer was wrong.'); expect(no).toContain('Still to pay: $113.00');
});
it('a booked call says when, who and which number, and why we cancelled; the link stands in the emails only when there is one', () => {
  const call = { ...SAMPLE, when: 'Tuesday, January 5 at 9:15 a.m.', minutes: '15', with: 'Jules', phone_end: '0161', call_url: 'https://cleanguys.ca/call/abc' };
  const at = (code: string, v: Record<string, unknown> = {}) => renderEmail(code, { ...call, ...v }, brand)!;
  expect(at('client_call_booked').text).toMatch(/Tuesday, January 5 at 9:15 a\.m\.\n[\s\S]*Who calls: Jules[\s\S]*ends in 0161[\s\S]*Move or cancel the call: https:\/\/cleanguys\.ca\/call\/abc/);
  for (const c of ['booked', 'moved', 'cancelled', 'reminder']) expect(at(`client_call_${c}`, { by_us: true }).text).not.toMatch(/m\.\./);
  expect(at('subcontractor_call_cancelled', { by_us: true, reason: 'I am at a site visit' }).text).toContain('I am at a site visit.');
  expect(at('client_call_cancelled').text).toContain('as you asked');
  for (const c of ['client_request_received', 'client_message_received', 'subcontractor_application_received']) { expect(at(c).html, c).toContain('https://cleanguys.ca/call/abc'); expect(at(c, { call_url: undefined }).text, c).not.toContain('Prefer to talk'); }
  expect(at('client_job_scheduled', { invite: 'REQUEST', ics_url: 'https://cleanguys.ca/api/job-ics/x' }).text).toMatch(/calendar invite is attached/); expect(at('client_job_scheduled', { invite: 'REQUEST', ics_url: 'https://cleanguys.ca/api/job-ics/x' }).text).not.toContain('Add it');
  expect(at('client_job_cancelled', { invite: 'CANCEL' }).text).toContain('takes it out of your calendar');
});
it('an answer about a job opens that job, an answer to a message the quote form', () => {
  const at = (v: Record<string, unknown>) => renderEmail('client_lead_reply', v, brand)!;
  const job = at({ message: 'The crew parks in front of the house.', job_number: 'CG-J-1', job_id: 'j1' });
  expect(job.subject).toBe('Your job CG-J-1');
  expect(job.text).toMatch(/\/account\/jobs\/j1/);
  expect(at({ message: 'Yes, we do.' }).text).toMatch(/\/quote/);
});
