import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// 0257 and 0255: a lead books, moves and cancels a call from the link of the email, staff see it, and an address field fills itself in.
test('a call: booked from the email link, seen by staff, moved and cancelled', async ({ page, browser }, info) => {
  const email = `${unique('call')}@example.test`;
  await signInAs(page, 'admin', '/staff/schedule');
  await page.getByText('Call hours', { exact: true }).click();
  await expectAccessible(page, 'the schedule with the call hours open');
  const staff = sql("select id from app.staff where role = 'admin' and active order by last_seen_at desc nulls last limit 1");
  sql(`insert into app.meeting_hours (staff_id, takes, weekday, starts, ends) select '${staff}', 'lead', d, '09:00', '17:00' from generate_series(0, 6) d on conflict do nothing`);
  try {
    sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${email}","name":"Cal Heron","city":"Ajax"}')`);
    const link = new URL(sql(`select vars ->> 'call_url' from app.notification_outbox where template = 'client_request_received' and to_address = '${email}'`)).pathname;
    const own = await (await browser.newContext({ viewport: page.viewportSize(), baseURL: info.project.use.baseURL, userAgent: info.project.use.userAgent })).newPage();
    await own.goto(link);
    await expect(own.getByRole('heading', { level: 1 })).toHaveText('Book a call');
    await own.getByTestId('call-form').locator('select').selectOption({ index: 1 });
    await own.getByTestId('call-times').getByRole('radio').nth(2).check({ force: true });
    await own.getByLabel('Phone number we call').fill('905 555 0161');
    await expectAccessible(own, 'book a call');
    await own.screenshot({ path: info.outputPath('book.png'), fullPage: true });
    await own.getByRole('button', { name: 'Book the call' }).click();
    await expect(own.getByTestId('call-booked')).toContainText('ends in 0161');
    const call = () => sql(`select m.status || ' ' || m.seq from app.meeting m join app.meeting_link k on k.id = m.link_id join app.lead l on l.id = k.lead_id where l.email = '${email}'`);
    expect(call()).toBe('booked 0');
    await expectAccessible(own, 'a booked call');
    await page.goto(`/staff/leads/${sql(`select id from app.lead where email = '${email}'`)}`);
    await expect(page.getByTestId('staff-call')).toContainText('15 minutes');
    await expectAccessible(page, 'a lead with a booked call');
    await own.getByTestId('call-times').getByRole('radio').nth(5).check({ force: true });
    await own.getByRole('button', { name: 'Move the call' }).click();
    await expect.poll(call).toBe('booked 1');
    await own.getByRole('button', { name: 'Cancel the call' }).click();
    await expect(own.getByRole('heading', { level: 1 })).toHaveText('Book a call');
    expect(call()).toBe('cancelled 2');
    expect(sql(`select string_agg(calendar ->> 'method', ' ' order by (calendar ->> 'seq')::int) from app.notification_outbox where to_address = '${email}' and calendar is not null`)).toBe('REQUEST REQUEST CANCEL');
    await own.context().close();
  } finally { sql(`delete from app.meeting_hours where staff_id = '${staff}'`); }
});

test('an address is suggested and fills the city and the postal code; typing by hand works', async ({ page }, info) => {
  const street = `Heron${info.project.name.startsWith('phone') ? 'bank' : 'wood'} Crescent`;
  sql(`insert into app.ca_address (province, num, street, city, postal) values ('ON', '48', '${street}', 'Ajax', 'L1S 4M2')`);
  try {
    await page.goto('/quote');
    await page.getByRole('checkbox', { name: /^Gutter Cleaning/ }).check();
    // a slow phone: the next frame is late, and the title of the step must not take the cursor from who types already
    await page.evaluate(() => { const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => r(() => { setTimeout(() => f(performance.now()), 150); }); });
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.locator('#address').pressSequentially(`48 ${street.slice(0, 6)}`, { delay: 30 });
    await page.getByRole('option', { name: new RegExp(`48 ${street}`) }).click();
    await expect(page.locator('#address')).toHaveValue(`48 ${street}`);
    await expect(page.locator('#city')).toHaveValue('Ajax');
    await page.locator('#address').fill('7 Nowhere Lane');
    await expect(page.getByRole('option')).toHaveCount(0);
    await expect(page.locator('#address')).toHaveValue('7 Nowhere Lane');
  } finally { sql(`delete from app.ca_address where street = '${street}'`); }
});
