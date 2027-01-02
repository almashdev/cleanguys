import { expect, test } from '@playwright/test';
import { expectAccessible, noOverflow, signInAs, sql, unique } from './helpers';

// 0232 (REQ-150) at 375 and 1440 with axe: one conversation for a client over chat, form and email, answered from the inbox; the same client on
// the job page; an email that was set aside becomes a lead.
test('the inbox: one conversation for a person, answered by email, linked by a person; a set aside email becomes a lead', async ({ page }) => {
  test.setTimeout(150_000);
  const tag = unique('inb'), email = `${tag}@example.test`, shot = async (n: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${n}.png`, fullPage: true }); };
  sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${email}","name":"Nora ${tag}","city":"Oakville","address":"12 Test Lane","postal":"L6J 1A1"}')`);
  const job = sql(`do $$ declare q record; begin
    perform app.quote_draft(jsonb_build_object('request_id', (select id from app.quote_request where email = '${email}')));
    select * into q from public.cleanguys_quotes where customer_email = '${email}';
    update app.quote_line set unit_cents = 10000, total_cents = 10000 where quote_id = q.id;
    perform app.quote_recalc(q.id);
    update public.cleanguys_quotes set status = 'sent', sent_at = now(), expires_at = now() + interval '5 days', signed_at = now(), chosen_date = current_date + 3 where id = q.id;
    perform app.quote_book(q.id);
  end $$; select job_id from public.cleanguys_quotes where customer_email = '${email}'`).split('\n').pop()!;
  const person = sql(`select 'customer:' || customer_id from public.cleanguys_jobs where id = '${job}'`), number = sql(`select job_number from public.cleanguys_jobs where id = '${job}'`);
  const mail = (id: string, from: string, words: string, more = '') => sql(`select public.server('inbound_mail_take', jsonb_build_object('message_id', '<${tag}-${id}>', 'from', '${from}', 'name', 'Nora ${tag}', 'to', 'hello@example.test', 'subject', 'The back gate', 'body', '${words}', 'words', '${words}', 'received_at', now()${more}))`);
  mail('1', email, `The gate code changed, ${tag}. Can the crew come after nine? We have a dog and he sleeps late.`);

  await signInAs(page, 'sales', '/staff/inbox');
  await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();
  const list = page.getByRole('region', { name: 'Conversations' }), thread = page.getByRole('region', { name: 'Conversation', exact: true });
  await list.getByRole('searchbox').fill(`changed, ${tag}`);
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByRole('listitem')).toContainText('Waits');
  await shot('list'); await expectAccessible(page, 'inbox list'); await noOverflow(page);
  await list.getByRole('listitem').getByRole('button').click();
  // the address is the client's, which proves nothing: a person says so
  await thread.getByRole('button', { name: 'Yes, link' }).click();
  await expect(page).toHaveURL(new RegExp(`c=${encodeURIComponent(person)}|c=${person}`));
  await expect(thread).toContainText(number);
  await thread.getByLabel(`Email to ${email}`).fill('After nine is fine.');
  await shot('thread'); await expectAccessible(page, 'a conversation'); await noOverflow(page);
  await thread.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(thread.getByRole('log')).toContainText('After nine is fine.');
  await expect(thread.getByLabel(`Email to ${email}`)).toHaveValue('');
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and subject = 'Re: The back gate'`)).toBe('1');

  // the job page has the same conversation
  await page.goto(`/staff/jobs/${job}`);
  const history = page.locator('section', { hasText: 'Messages and history' }).last();
  await expect(history).toContainText('After nine is fine.');
  await shot('job'); await expectAccessible(page, 'job with history'); await noOverflow(page);
  await page.getByRole('link', { name: 'Open the conversation' }).click();
  await expect(thread.getByRole('log')).toContainText('The gate code changed');

  // an old link to Messages comes here; Finance reads and has no answer box
  await page.context().clearCookies(); await signInAs(page, 'finance', '/staff');
  await page.goto('/staff/messages'); await expect(page).toHaveURL(/\/staff\/inbox$/);
  await page.goto(`/staff/inbox?c=${person}`);
  await expect(thread.getByRole('log')).toContainText('The gate code changed'); await expect(thread.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0);

  // a text is a conversation too: the old link to it opens exactly that one, it has the text box, and No answer needed takes it off Unanswered
  const phone = `+1416555${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
  const text = sql(`with t as (insert into app.phone_thread (phone, unread, last_at) values ('${phone}', 1, now()) returning id), m as (insert into app.phone_message (id, thread_id, direction, at, body, kind) select '${tag}-t', id, 'in', now() - interval '3 minutes', 'A text from ${tag}', 'reply' from t) select id from t`);
  await page.context().clearCookies(); await signInAs(page, 'dispatch', '/staff/unanswered');
  await expect(page.locator(`a[href="/staff/inbox?c=text:${text}"]`).first()).toBeVisible();
  await page.goto(`/staff/messages?id=${text}`);
  await expect(page).toHaveURL(new RegExp(`/staff/inbox\\?c=text(:|%3A)${text}$`));
  await expect(thread.getByRole('log')).toContainText(`A text from ${tag}`);
  await shot('text'); await expectAccessible(page, 'a text conversation'); await noOverflow(page);
  await thread.getByRole('button', { name: 'No answer needed' }).click();
  await expect(thread.getByRole('button', { name: 'No answer needed' })).toHaveCount(0);
  await page.goto('/staff/unanswered'); await expect(page.locator(`a[href="/staff/inbox?c=text:${text}"]`)).toHaveCount(0);

  // an email that made no lead
  const pitch = `pitch-${tag}@example.test`;
  sql(`insert into app.inbound_mail (message_id, from_address, from_name, to_address, subject, body, status, why, received_at, created_at) values ('<${tag}-p>', '${pitch}', 'Pia ${tag}', 'hello@example.test', 'Newsletter ${tag}', 'Do you clean the windows of a shop on Lakeshore Road?', 'set aside', 'pitch', now(), now())`);
  await page.context().clearCookies(); await signInAs(page, 'sales', '/staff/leads');
  await page.getByRole('link', { name: 'Set aside' }).click();
  const row = page.getByRole('listitem').filter({ hasText: `Newsletter ${tag}` });
  await expect(row).toContainText('Somebody who sells to us');
  await shot('aside'); await expectAccessible(page, 'set aside'); await noOverflow(page);
  await row.getByRole('button', { name: 'This is a customer' }).click();
  // the list refreshes by itself and the row goes: the words and the address of the lead are read in one step
  const said = await row.getByRole('link', { name: 'Open' }).evaluate((a) => ({ words: a.parentElement!.textContent, url: a.getAttribute('href')! }));
  expect(said.words).toContain('It is a lead now'); await page.goto(said.url);
  await page.waitForURL(/\/staff\/leads\/[0-9a-f-]{36}$/);
  await expect(page.getByText(`Pia ${tag}`).first()).toBeVisible();
  await shot('lead');
});
