import { expect, test } from '@playwright/test';
import { closeNews, expectAccessible, noOverflow, signInAs, sql, unique } from './helpers';

// A job with no street address (0279): the client is not told, a To do asks Dispatch, and the box on the job sends what waited.
test('a job with no street address is confirmed once Dispatch writes it', async ({ page }) => {
  const mail = `${unique('noaddress')}@example.test`, street = `Plover${unique('x').replace(/[^a-z]/g, '')} Road`, fleet = `Crew ${unique('a')}`;
  sql(`insert into app.ca_address (province, num, street, city, postal) values ('ON', '48', '${street}', 'Ajax', 'L1S 4M2')`);
  const id = sql(`with f as (insert into public.cleanguys_fleets (slug, name, owner_email, status) values ('${unique('crew')}', '${fleet}', '${unique('crew')}@example.test', 'active') returning id)
    insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, fleet_id, scheduled_date) select 'CG-J-${Date.now() % 1e7}', '${mail}', '{"city": "Ajax"}', 'window_cleaning', 'scheduled', id, current_date + 9 from f returning id`).split('\n')[0]!;
  const told = () => sql(`select count(*) from app.notification_outbox where to_address = '${mail}' and template = 'client_job_scheduled'`);
  const asked = () => sql(`select count(*) from app.todo where job_id = '${id}' and kind = 'job_address' and done_at is null`);
  try {
    expect([told(), asked()]).toEqual(['0', '1']);
    await closeNews(page);
    await signInAs(page, 'finance', `/staff/jobs/${id}`);
    await expect(page.getByTestId('job-address')).toHaveCount(0);
    await signInAs(page, 'dispatch', `/staff/jobs/${id}`);
    const box = page.getByTestId('job-address');
    await page.getByRole('link', { name: 'Add it' }).click(); await expect(box).toBeInViewport(); await noOverflow(page); await expectAccessible(page, 'the job with no address');
    await box.getByLabel('Street address').fill('Main Street'); await box.getByRole('button', { name: 'Save the address' }).click();
    await expect(page.getByText('Write the street address with its number.').first()).toBeVisible();
    await box.getByLabel('Street address').fill(''); await box.getByLabel('Street address').pressSequentially(`48 ${street.slice(0, 7)}`, { delay: 30 });
    await page.getByRole('option', { name: new RegExp(`48 ${street}`) }).click();
    await expect(box.getByLabel('Postal code')).toHaveValue('L1S 4M2');
    await box.getByRole('button', { name: 'Save the address' }).click();
    await expect(box).toHaveCount(0);
    await expect(page.getByText(`48 ${street}`).first()).toBeVisible();
    expect([told(), asked()]).toEqual(['1', '0']);
  } finally { sql(`delete from app.ca_address where street = '${street}'`); }
});
