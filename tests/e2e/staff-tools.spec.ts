import { samplePdf } from '@almash/kit/sign-docs/sample';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { signInAs, sql, unique } from './helpers';

// The shared staff tools, used by a made-up person in every role (platform REQ-046). What other files prove already is not
// done again: Sales sends a PDF to be signed (documents), a visitor plays and wins (games), a client tips (tips), and which
// role opens which page (pages). Calls with their scripts, texts, the staff meeting and interviews are in the Almash hub.
type Role = Parameters<typeof signInAs>[1];
const wide = { viewport: { width: 1440, height: 900 } };
const open: BrowserContext[] = [];
const as = async (browser: Browser, role: Role, path: string): Promise<Page> => {
  const ctx = await browser.newContext(wide); open.push(ctx);
  const page = await ctx.newPage(); await signInAs(page, role, path); return page;
};
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop-1440', 'the tools at a phone width are in their own files'); });
test.afterEach(async () => { for (const c of open.splice(0)) await c.close(); });

test('leads: the one to call now is first, with the reason, for Sales and Admin', async ({ browser }) => {
  const tag = unique('heat').replace(/\d/g, 'x'), seen = `v-${tag}`;
  // the cool one is the newest, so newest first would put it on top
  sql(`insert into app.lead (form, name, email, phone, message, status, in_service_area, visitor, created_at, last_contact_at, follow_up_at) values
    ('quote', 'Hot ${tag}', '${tag}-h@example.test', '+15550100', null, 'contacted', true, '${seen}', now() - interval '3 days', now() - interval '2 days', now() - interval '1 hour'),
    ('contact', 'Cool ${tag}', '${tag}-c@example.test', null, 'Hello', 'contacted', false, null, now(), now(), null)`);
  // another file may have picked an order for these people, and the list keeps it
  sql(`delete from app.list_sort where list = 'leads'`);
  sql(`insert into app.visitor_signal (visitor, kind, path) values ('${seen}', 'contact_click', '/contact')`);
  for (const role of ['sales', 'admin'] as const) {
    const page = await as(browser, role, '/staff/leads');
    const rows = page.getByTestId('leads-table').locator('tbody tr');
    const names = await rows.allInnerTexts(), at = (n: string) => names.findIndex((t) => t.includes(`${n} ${tag}`));
    expect(at('Hot'), role).toBeGreaterThanOrEqual(0);
    expect(at('Cool') === -1 || at('Hot') < at('Cool'), `${role}: the hot one is above the newer cool one`).toBe(true);
    await expect(rows.nth(at('Hot')).getByTestId('lead-heat')).toHaveText('Hot: contact is due, asked for a price, left a phone number');
    await page.getByRole('link', { name: `Hot ${tag}` }).click();
    await expect(page.getByTestId('lead-hot')).toContainText('Tapped to call or write');
  }
});

test('live chat: Dispatch and Admin answer and the visitor reads it; Finance is refused', async ({ page, browser }) => {
  await page.goto('/about');
  await page.getByRole('button', { name: 'Chat', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Chat with CleanGuys' }), ask = unique('I want to talk to a person');
  await panel.getByLabel('Your message').fill(ask);
  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(panel.getByText('A team member will join soon.')).toBeVisible({ timeout: 30_000 });
  const [chat, number] = sql(`select c.id || '|LC-' || c.number from app.chat_conversation c join app.chat_message m on m.conversation_id = c.id where m.body = '${ask}'`).split('|') as [string, string];
  for (const role of ['dispatch', 'admin'] as const) {
    const desk = await as(browser, role, '/staff/unanswered');
    if (role === 'dispatch') await expect(desk.getByTestId('unanswered')).toContainText(ask);
    await desk.goto('/staff/chat');
    await desk.getByLabel('Chats').getByRole('button').filter({ hasText: number }).click();
    await desk.getByRole('button', { name: 'Take this chat' }).click();
    await expect(desk.getByLabel('Conversation')).toContainText(ask);
    await desk.getByLabel('Reply', { exact: true }).fill(`An answer from ${role}`);
    await desk.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(panel.getByText(`An answer from ${role}`)).toBeVisible({ timeout: 30_000 });
    // one person holds a chat: it is handed back before the next one answers
    await desk.getByRole('button', { name: 'Hand back' }).click();
    await expect(desk.getByRole('button', { name: 'Take this chat' })).toBeVisible();
  }
  expect(sql(`select string_agg(s.role, ',' order by m.id) from app.chat_message m join app.staff s on s.id = m.staff_id where m.sender = 'staff' and m.conversation_id = '${chat}'`)).toBe('dispatch,admin');
  const finance = await as(browser, 'finance', '/staff/chat');
  await expect(finance.getByText('Your role does not include this.')).toBeVisible();
  const r = await finance.evaluate(async () => { const x = await fetch('/api/staff/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"action":"inbox"}' }); return { status: x.status, body: await x.text() }; });
  expect(r.status).toBe(403);
  expect(r.body).not.toContain(ask);
});

test('a document to sign: Admin, Dispatch and Finance each fill one in, send it, and the client signs', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const file = { name: 'form.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await samplePdf()) };
  for (const role of ['admin', 'dispatch', 'finance'] as const) {
    const tag = unique(`sd-${role}`), to = `${tag}@example.test`;
    const desk = await as(browser, role, '/staff/documents');
    await desk.getByLabel(/^PDF, up to/).setInputFiles(file);
    await desk.getByLabel(/^Title/).fill(`Form ${tag}`);
    await desk.getByLabel('Full name').fill('Cleo Client');
    await desk.getByLabel('Email').fill(to);
    await desk.getByRole('button', { name: 'Upload and find the places' }).click();
    await expect(desk.getByText(/^Found \d+ places/)).toBeVisible();
    await desk.getByRole('button', { name: 'Send to be signed' }).click();
    await expect(desk.getByTestId('doc-next')).toContainText('Waiting for their signature');
    const link = /\/document\/[0-9a-f]{64}/.exec(sql(`select vars::text from app.notification_outbox where to_address = '${to}' and template = 'document_to_sign'`))![0];
    await page.goto(link);
    for (const f of await page.locator('#sg-fill ~ label input:not([type=checkbox])').all()) if (!(await f.inputValue())) await f.fill('12 Sample Street');
    await page.getByLabel(/^Your full name/).fill('Cleo Client');
    await page.getByRole('checkbox').last().check();
    await page.getByRole('button', { name: 'Sign and finish' }).click();
    await expect(page.getByTestId('sign-done')).toBeVisible();
    await expect(async () => { await desk.reload(); await expect(desk.getByRole('link', { name: 'Download the signed PDF' })).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 30_000 });
  }
});

test('a tip: Dispatch records it, Sales sees their share, an Admin changes the split, Finance pays it', async ({ browser }) => {
  const tag = unique('tt'), number = `CG-J-S${tag.slice(-6)}`, mail = `${tag}@example.test`;
  const sales = await as(browser, 'sales', '/staff/tips');
  const who = sql(`select id from app.staff where email = 'sales@example.test'`);
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas) values ('${tag}', 'Crew ${tag}', '${tag}-crew@example.test', '+15550101', 'active', '{gutter-cleaning}', '{oakville}') returning id`).split('\n')[0]!;
  const job = sql(`with q as (insert into public.cleanguys_quotes (customer_email, customer_name, number, status, total_cents, booked_by) values ('${mail}', 'Tia Client', 'Q-${tag.slice(-8)}', 'booked', 56500, '${who}') returning id)
    insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, fleet_id, customer_id, quote_id)
    select '${number}', '${mail}', '{"line1":"3 Pine St","city":"Oakville"}', 'gutter_cleaning', 'completed', 565, '${crew}', app.customer_for('${mail}', 'Tia Client', '+15550102'), id from q returning id`).split('\n')[0]!;
  const shares = () => sql(`select string_agg(s.kind || ':' || s.cents || ':' || (s.paid_at is not null), ',' order by s.kind) from app.tip_share s join app.tip t on t.id = s.tip_id where t.job_id = '${job}'`);

  const dispatch = await as(browser, 'dispatch', `/staff/jobs/${job}`);
  await dispatch.getByLabel('Tip ($)').fill('40');
  await dispatch.getByRole('button', { name: 'Record the tip' }).click();
  await expect(dispatch.getByTestId('job-tips')).toContainText('$40.00');
  expect(shares()).toBe('crew:2000:false,sales:2000:false');
  await sales.reload();
  await expect(sales.getByTestId('my-tips')).toContainText(`${number} · $20.00`);
  await expect(sales.getByTestId('all-tips'), 'Sales sees only the own share').toHaveCount(0);

  const admin = await as(browser, 'admin', '/staff/tips');
  const row = admin.getByTestId('all-tips').getByRole('listitem').filter({ hasText: number });
  await row.getByText('Change the split').click();
  await row.getByLabel('Crew ($)').fill('30');
  await row.getByLabel('Salesperson ($)').fill('10');
  await row.getByRole('button', { name: 'Save the split' }).click();
  await expect(row).toContainText('split changed by an Admin');
  expect(shares()).toBe('crew:3000:false,sales:1000:false');

  const finance = await as(browser, 'finance', '/staff/tips');
  await expect(finance.getByText('Change the split')).toHaveCount(0);
  await finance.getByRole('listitem').filter({ hasText: 'Sales Tester' }).filter({ has: finance.getByRole('button', { name: 'Paid with pay' }) }).getByRole('button').click();
  await expect.poll(shares).toBe('crew:3000:false,sales:1000:true');
  await sales.reload();
  await expect(sales.getByTestId('my-tips').getByRole('listitem').filter({ hasText: number })).toContainText('paid with pay');
});

test('prize games: Sales marks a code used, an Admin changes a prize', async ({ browser }) => {
  const code = `CG${Math.random().toString(36).replace(/[^a-z2-9]/g, '').slice(0, 6).padEnd(6, 'k').toUpperCase()}`;
  sql(`with p as (insert into app.game_play (visitor, game, prize_key, revealed_at) select gen_random_uuid(), 'dice', key, now() from app.game_prize where not replay and active order by key limit 1 returning id, visitor, prize_key)
    insert into app.game_claim (play_id, code, first_name, email, visitor, prize_key, expires_at) select id, '${code}', 'Gia', '${code.toLowerCase()}@example.test', visitor, prize_key, now() + interval '7 days' from p`);
  const sales = await as(browser, 'sales', '/staff/games');
  await expect(sales.getByRole('heading', { name: /^Prizes/ }), 'only an Admin sets prizes').toHaveCount(0);
  const row = sales.getByRole('listitem').filter({ hasText: code });
  await row.getByRole('button', { name: 'Mark used' }).click();
  await expect(row).toContainText('· used ');
  expect(sql(`select (used_at is not null)::text from app.game_claim where code = '${code}'`)).toBe('true');

  const [key, was] = sql(`select key || '|' || weight from app.game_prize where active and not replay order by key limit 1`).split('|') as [string, string];
  const admin = await as(browser, 'admin', '/staff/games');
  try {
    await admin.locator(`#w_${key}`).fill(String(Number(was) + 1));
    await admin.locator('form').filter({ has: admin.locator(`#w_${key}`) }).getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => sql(`select weight from app.game_prize where key = '${key}'`)).toBe(String(Number(was) + 1));
  } finally { sql(`update app.game_prize set weight = ${was} where key = '${key}'`); }
});
