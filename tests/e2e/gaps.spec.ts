import { expect, test } from '@playwright/test';
import { expectAccessible, lastSignInLink, noOverflow, signInAs, signInClient, sql, unique } from './helpers';

// 0230 (REQ-150) at 375 and 1440 with axe: a problem while the crew is at work, a new device, the chat's name, Unanswered, and a job paid twice.
test('a client reports a problem while the crew is at work, and the desk sees who waits and what was paid twice', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const tag = unique('gap'), email = `${tag}@example.test`;
  sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${email}","name":"Dana ${tag}","city":"Oakville","address":"12 Test Lane","postal":"L6J 1A1"}')`);
  const job = sql(`do $$ declare q record; begin
    perform app.quote_draft(jsonb_build_object('request_id', (select id from app.quote_request where email = '${email}')));
    select * into q from public.cleanguys_quotes where customer_email = '${email}';
    update app.quote_line set unit_cents = 10000, total_cents = 10000 where quote_id = q.id;
    perform app.quote_recalc(q.id);
    update public.cleanguys_quotes set status = 'sent', sent_at = now(), expires_at = now() + interval '5 days', signed_at = now(), chosen_date = (now() at time zone 'America/Toronto')::date where id = q.id;
    perform app.quote_book(q.id);
  end $$; select job_id from public.cleanguys_quotes where customer_email = '${email}'`).split('\n').pop()!;
  sql(`update public.cleanguys_jobs set status = 'in_progress', scheduled_date = (now() at time zone 'America/Toronto')::date where id = '${job}'`);
  const number = sql(`select job_number from public.cleanguys_jobs where id = '${job}'`);
  await signInClient(page, email);
  await page.goto(`/account/jobs/${job}`);
  await page.getByText('Something wrong right now?', { exact: true }).click();
  await expect(page.getByTestId('report-problem')).toContainText('call 911 first');
  await expectAccessible(page, 'a job at work'); await noOverflow(page);
  await page.getByLabel('What is it about?').selectOption('safety');
  await page.getByLabel('What is wrong, and where?').fill('The ladder stands on the wet deck.');
  await page.getByRole('button', { name: 'Send the report' }).click();
  await expect(page.getByTestId('problem')).toContainText('Our dispatch team has it now');

  // the chat of a signed-in client carries their name, whatever the page sends
  const chat = await page.evaluate(async () => (await (await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'open', page: '/account', name: 'Somebody', email: 'x@example.test' }) })).json()) as { token: string });
  expect(sql(`select name || ':' || email from app.chat_conversation where token = '${chat.token}'`)).toBe(`Dana ${tag}:${email}`);

  // the browser holds the chat; the client signs out: the key is gone, and it opens nothing for whoever has it
  const ask = (body: object) => page.evaluate(async (b) => (await (await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json()) as { ok: boolean }, body);
  expect((await ask({ action: 'poll', token: chat.token })).ok).toBe(true);
  await page.evaluate((t) => localStorage.setItem('ak_chat', t), chat.token);
  if (page.viewportSize()!.width < 1024) await page.getByRole('button', { name: 'Menu' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).click(); await page.waitForURL('**/account/login');
  expect(await page.evaluate(() => localStorage.getItem('ak_chat'))).toBeNull();
  for (const action of ['poll', 'send', 'contact']) expect((await ask({ action, token: chat.token, text: 'Hi', email: 'next@example.test' })).ok).toBe(false);

  // another browser is a new device
  for (let n = 0; n < 2; n++) {
    const other = await browser.newContext(); const p = await other.newPage();
    await p.goto('/account/login'); await p.getByLabel('Email address').fill(email); await p.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect.poll(() => sql(`select count(*) from app.notification_outbox where template = 'account_sign_in_link' and to_address = '${email}'`)).toBe(String(n + 1));
    await p.goto(lastSignInLink(email)); await p.locator('#main').getByRole('button', { name: 'Sign in' }).click(); await p.waitForURL('**/account'); await other.close();
  }
  expect(sql(`select count(*) from app.notification_outbox where template = 'account_security_notice' and to_address = '${email}'`)).toBe('1');

  // paid twice: a To do for Finance that opens the job, and the button that records the money given back
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const finance = await ctx.newPage(); await signInAs(finance, 'finance', '/staff/todos');
  const staff = sql(`select id from app.staff limit 1`);
  for (let n = 0; n < 2; n++) sql(`insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, recorded_by) values ('${number}', 'manual', 'etransfer', 'succeeded', 11300, 11300, '${staff}')`);
  await finance.reload();
  await finance.getByRole('link', { name: new RegExp(`too much was paid on ${number}`) }).or(finance.getByText(`$113 too much was paid on ${number}`)).or(finance.getByText(`$113.00 too much was paid on ${number}`)).first().waitFor();
  await finance.goto(`/staff/jobs/${job}`);
  await expect(finance.getByTestId('hand-back')).toContainText('Too much was paid');
  await finance.getByLabel('Kept for a next job ($)').fill('13');
  await finance.getByLabel('What the client agreed to').fill('Keeps it for the spring visit');
  await expectAccessible(finance, 'a job paid twice'); await noOverflow(finance);
  await finance.screenshot({ path: test.info().outputPath('paid-twice.png'), fullPage: true });
  await finance.getByRole('button', { name: 'Keep it as credit' }).click();
  await expect(finance.getByTestId('kept')).toContainText('kept as credit');
  await finance.getByLabel('Why it ends').fill('The client wants it back');
  await finance.getByRole('button', { name: 'End the credit of $13' }).click();
  await expect(finance.getByTestId('kept')).toContainText('ended: The client wants it back');
  await finance.getByRole('button', { name: /^I gave back \$113/ }).click();
  await expect.poll(() => sql(`select count(*) from app.todo where job_id = '${job}' and kind = 'paid_over' and done_at is null`)).toBe('0');

  const dctx = await browser.newContext({ viewport: page.viewportSize()! });
  const desk = await dctx.newPage(); await signInAs(desk, 'dispatch', '/staff/unanswered');
  const row = desk.getByTestId('unanswered').getByRole('listitem').filter({ hasText: number });
  await expect(row).toContainText('Problem on a job');
  await expect(row.getByRole('link', { name: 'Answer' })).toHaveAttribute('href', '/staff/incidents');
  await expect(desk.getByRole('link', { name: 'Open the hub' })).toHaveAttribute('href', /\/unanswered$/);
  await expectAccessible(desk, 'Unanswered'); await noOverflow(desk);
  await desk.screenshot({ path: test.info().outputPath('unanswered.png') }); await ctx.close(); await dctx.close();
});
