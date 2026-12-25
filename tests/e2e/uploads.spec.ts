import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectAccessible, sql, unique } from './helpers';

// REQ-112: several photos picked at once go out behind the crew, who moves on; "Job done" waits for them, the crew does not.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pics = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: PNG }));

test('a crew picks many photos, presses Job done, goes on, and the job is done when the photos are in', async ({ page, baseURL }) => {
  const tag = unique('upl');
  const token = `e2e${tag.replace(/[^a-z0-9]/g, '')}${'x'.repeat(40)}`.slice(0, 48);
  const fleet = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, status, plan) values ('${tag}', 'Crew Upload', '${tag}@example.test', 'active', 'free') returning id`).split('\n')[0]!;
  sql(`insert into app.sub_session (token_sha256, fleet_id, expires_at) values ('${createHash('sha256').update(token).digest('hex')}', '${fleet}', now() + interval '1 day')`);
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, fleet_id, status, service_address, service_type, scheduled_date, quoted_amount_cad, fleet_payout_cad)
    values ('CG-J-${tag.slice(-6)}', '${tag}-c@example.test', '${fleet}', 'in_progress', '{"line1":"1 Test Rd","city":"Ajax"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date, 100, 80) returning id`).split('\n')[0]!;
  await page.context().addCookies([{ name: 'cg_sub', value: token, url: baseURL! }]);
  // a slow phone: nothing arrives until the crew has gone on
  let open = () => {}; const gate = new Promise<void>((r) => { open = r; });
  await page.route('**/api/uploads/crew-photo', async (r) => { await gate; await r.continue(); });

  await page.goto(`/subcontractor/jobs/${job}`);
  const lines = await page.locator('input[name="ticked"]').all();
  for (const box of lines) await box.check();
  if (lines.length) { await page.getByRole('button', { name: 'Save the checklist' }).click(); await expect(page.getByText('Checklist saved.')).toBeVisible(); }
  const pick = page.getByTestId('before-photos-input');
  await expect(pick).toHaveAttribute('multiple', '');
  expect(await pick.getAttribute('capture')).toBeNull();
  await pick.setInputFiles(pics(3));
  await page.getByTestId('after-photos-input').setInputFiles(pics(2));
  await expect(page.getByTestId('before-photos').getByRole('listitem')).toHaveCount(3);
  await expectAccessible(page, 'a job with photos on their way');
  await page.getByTestId('before-photos').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/uploads-${page.viewportSize()!.width}.png` });
  await page.getByRole('button', { name: 'Job done' }).click();
  await expect(page.getByText('Saves by itself when your photos arrive. You can carry on.')).toBeVisible();

  await page.getByRole('link', { name: 'Calendar' }).filter({ visible: true }).first().click();
  await page.waitForURL('**/subcontractor/calendar');
  await expect(page.getByTestId('upload-tray')).toContainText('Sending 5 photos');
  await page.screenshot({ path: `test-results/uploads-tray-${page.viewportSize()!.width}.png` });
  // the job is not done without its photos
  expect(sql(`select status from public.cleanguys_jobs where id = '${job}'`)).toBe('in_progress');
  open();
  await expect.poll(() => sql(`select status from public.cleanguys_jobs where id = '${job}'`), { timeout: 20_000 }).toBe('completed');
  expect(sql(`select string_agg(photo_type || n, ' ' order by photo_type) from (select photo_type, count(*) n from public.cleanguys_job_photos where job_id = '${job}' group by 1) x`)).toBe('after2 before3');
  await expect(page.getByTestId('upload-tray')).toHaveCount(0);

  // signing out leaves nothing of the crew's on the device
  await page.getByRole('button', { name: 'Menu' }).filter({ visible: true }).click({ timeout: 2_000 }).catch(() => undefined);
  await page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).click();
  await page.waitForURL('**/subcontractor/sign-in**');
  expect(await page.evaluate(() => localStorage.getItem('cg-crew-uploads-user'))).toBeNull();
});

test('the phone app sends a photo as a form: twice is once, and another company stores nothing', async ({ request }) => {
  const crew = (tag: string) => {
    const token = `e2e${tag.replace(/[^a-z0-9]/g, '')}${'y'.repeat(43)}`.slice(0, 43);
    const fleet = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, status, plan) values ('${tag}', 'Crew App', '${tag}@example.test', 'active', 'free') returning id`).split('\n')[0]!;
    sql(`insert into app.sub_session (token_sha256, fleet_id, expires_at) values ('${createHash('sha256').update(token).digest('hex')}', '${fleet}', now() + interval '1 day')`);
    return { token, fleet };
  };
  const a = crew(unique('upa')), b = crew(unique('upb'));
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, fleet_id, status, service_address, service_type, scheduled_date, quoted_amount_cad, fleet_payout_cad)
    values ('CG-J-${unique('m').slice(-6)}', 'app-c@example.test', '${a.fleet}', 'in_progress', '{"line1":"1 Test Rd","city":"Ajax"}', 'window_cleaning', (now() at time zone 'America/Toronto')::date, 100, 80) returning id`).split('\n')[0]!;
  const send = (path: string, token: string, key: string, more: Record<string, string> = {}) => request.post(`/api/m/v1${path}`, {
    headers: { authorization: `Bearer ${token}`, 'x-cleanguys-build': '99', 'idempotency-key': key }, multipart: { role: 'crew', ...more, file: { name: 'p.png', mimeType: 'image/png', buffer: PNG } } });
  const k = '00000000-0000-4000-8000-0000000000c1';
  for (const n of [1, 2]) { const r = await send(`/crew/jobs/${job}/photos`, a.token, k, { kind: 'before' }); expect(r.status(), `try ${n}`).toBe(200); expect((await r.json()).data.upload).toBe(k); }
  expect(sql(`select count(*) from public.cleanguys_job_photos where job_id = '${job}'`)).toBe('1');
  expect((await send(`/crew/jobs/${job}/photos`, b.token, k, { kind: 'before' })).status()).toBe(422);
  expect((await send(`/crew/jobs/${job}/photos`, 'z'.repeat(43), k, { kind: 'before' })).status()).toBe(401);
  // the insurance proof goes ahead of its Save, and only its own company can name it
  const d = '00000000-0000-4000-8000-0000000000d1';
  expect((await send('/crew/documents/file', a.token, d)).status()).toBe(200);
  const save = (token: string) => request.post('/api/m/v1/crew/documents', { headers: { authorization: `Bearer ${token}`, 'x-cleanguys-build': '99' }, data: { kind: 'insurance', expires_on: '2099-01-01', upload: d } });
  expect((await save(b.token)).status()).toBe(422);
  expect((await save(a.token)).status()).toBe(200);
  expect(sql(`select count(*) from app.sub_document where fleet_id = '${a.fleet}'`)).toBe('1');
});
