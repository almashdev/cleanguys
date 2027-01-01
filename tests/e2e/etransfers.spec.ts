import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// Money that comes by e-Transfer (0221): the client reads how to send it and says it is sent, Finance says it did not work, records it from
// the bank's email, takes it back with a reason, and the client owes it again.
test('an e-Transfer deposit: sent, did not work, recorded from the bank email, taken back', async ({ page, browser }, info) => {
  const tag = unique('tess'), email = `${tag}@example.test`, name = `Tess ${tag.split('-')[1]}`;
  const shot = async (p: typeof page, what: string) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${what}-${info.project.name}.png`, fullPage: true }); };
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const fin = await ctx.newPage();
  await signInAs(fin, 'admin', '/staff/payments');
  const door = (call: string, p: object) => sql(`select app.door((select id from app.staff where role = 'admin' and active order by created_at limit 1), 'aal2', 'staff_do', '${call}', '${JSON.stringify(p)}')`);
  sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${email}","name":"${name}","city":"Ajax"}')`);
  const q = JSON.parse(door('quote_draft', { request_id: sql(`select id from app.quote_request where email = '${email}'`) })) as { id: string };
  door('quote_save', { id: q.id, lines: [{ label: 'Gutter cleaning', unit: '1000' }] });
  door('quote_send', { id: q.id });
  sql(`update public.cleanguys_quotes set signed_at = now(), chosen_date = (now() at time zone 'America/Toronto')::date + 12 where id = '${q.id}'`);
  const [token, number] = sql(`select view_token || ',' || number from public.cleanguys_quotes where id = '${q.id}'`).split(',') as [string, string];

  // the client: how to send it, under the card, and "I sent the e-Transfer"
  await page.goto(`/q/${token}`);
  await page.getByRole('button', { name: 'Pay the $282.50 deposit' }).click();
  await page.waitForURL(/\/pay\//);
  await expect(page.getByTestId('etransfer')).toContainText(number);
  await expectAccessible(page, 'the pay page with both ways');
  await shot(page, 'pay');
  await page.getByRole('button', { name: 'I sent the e-Transfer' }).click();
  await expect(page.getByTestId('etransfer-sent')).toContainText('You told us it is sent');

  // Finance: it is not in the bank
  await fin.reload();
  const said = fin.getByTestId('said').filter({ hasText: number });
  await expect(said).toContainText('the client said it is sent');
  await said.getByText('The e-Transfer did not work').click();
  await said.getByLabel(/What went wrong/).fill('The security answer was wrong.');
  await said.getByRole('button', { name: 'Tell the client' }).click();
  await expect.poll(() => sql(`select vars ->> 'reason' from app.notification_outbox where template = 'client_etransfer_declined' and to_address = '${email}'`)).toBe('The security answer was wrong.');

  // it arrives: the bank email waits with the quote chosen, and Finance records it
  sql(`select public.server('bank_receipt_take', jsonb_build_object('ref', '${tag}', 'amount_cents', 28250, 'sender_name', '${name}', 'memo', '${number}', 'bank_reference', 'E2E${tag.replace(/\W/g, '')}', 'sent_at', now(), 'verified', true, 'deposited', true))`);
  await fin.reload();
  const row = fin.getByTestId('bank-receipt').filter({ hasText: name });
  await expect(row.getByRole('combobox')).toHaveValue(`quote:${q.id}`);
  await expectAccessible(fin, 'Payments with an e-Transfer');
  await shot(fin, 'payments');
  await row.getByRole('button', { name: 'Record $282.50' }).click();
  await expect(fin.getByText('Recorded. The client gets a receipt by email.')).toBeVisible();
  const job = sql(`select job_id from public.cleanguys_quotes where id = '${q.id}'`);

  // it was not theirs: taken back with a reason, the client owes it again
  await fin.goto(`/staff/jobs/${job}`);
  const fix = fin.getByTestId('put-right');
  await fix.getByText('Put it right').first().click();
  await fix.getByLabel('What to do').selectOption('take_back');
  await fix.getByLabel('Why').fill('The bank took it back.');
  await expectAccessible(fin, 'a job with a payment to put right');
  await shot(fin, 'job');
  await fix.getByRole('button', { name: 'Put it right' }).click();
  await expect(fin.getByText(/Taken back/)).toBeVisible();
  await page.goto(`/q/${token}`);
  await expect(page.getByTestId('deposit-back')).toContainText('$282.50 deposit still has to come in');
  await expectAccessible(page, 'a booked quote that owes its deposit again');
  await shot(page, 'quote-back');
  await page.getByRole('button', { name: 'Pay the $282.50 deposit' }).click();
  await page.waitForURL(/\/pay\//);
  expect(sql(`select count(*) from app.notification_outbox where template = 'client_payment_corrected' and to_address = '${email}'`)).toBe('1');
  await ctx.close();
});
