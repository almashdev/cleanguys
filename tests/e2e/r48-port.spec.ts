import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// Release 4 (0050, the CarmaCars release 48 port) end to end at 375 and 1440 with axe: the drawn hero mark, the pause
// control and the run-time public values; a fee blocked until its evidence, a damage claim, the dispute pack; a lead's
// source, a listing, the data check pop-up, Work chats, and suspension with the restore page.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('the home page draws its mark, has the pause control and carries no build-time key', async ({ page }) => {
  // the cookie notice answered, so nothing lies over the footer
  await page.addInitScript(() => localStorage.setItem('cg_cookies', 'essential'));
  await page.goto('/');
  await expect(page.getByTestId('hero-mark')).toBeVisible();
  await expect(page.locator('meta[name="cg-env"]')).toHaveCount(1);
  const pause = page.getByTestId('motion-pause').first();
  await pause.scrollIntoViewIfNeeded();
  const diag = await page.evaluate(() => { const b = document.querySelector('[data-testid="motion-pause"]') as HTMLElement; const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) as HTMLElement | null; return { rect: [r.left, r.top, r.width, r.height], vp: [innerWidth, innerHeight], top: t ? `${t.tagName}.${String(t.className).slice(0, 60)}#${t.id} testid=${t.dataset?.testid} in=${t.closest('[data-ak-card],[data-ak-float]')?.className}` : null }; });
  console.log('DIAG ' + JSON.stringify(diag));
  await pause.click({ timeout: 8000 }).catch((e) => { console.log('DIAGCLICK ' + String(e.message).slice(0, 600)); throw e; });
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await pause.click();
  await expectAccessible(page, 'the home page');
});

test('a fee waits for its evidence, a claim is decided, and the dispute pack is built', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const tag = unique('fee');
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas, postal) values ('${tag}', 'Crew ${tag}', '${tag}@example.test', '+14165550171', 'active', '{gutter-cleaning}', '{oakville}', 'L6H 1A1') returning id`).split('\n')[0]!;
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, scheduled_date, fleet_id, customer_id)
    values ('CG-J-F${tag.slice(-6)}', '${tag}-c@example.test', '{"line1":"5 Elm St","city":"Oakville","postal":"L6H 1A1"}', 'gutter_cleaning', 'completed', 565, (now() at time zone 'America/Toronto')::date, '${crew}',
    app.customer_for('${tag}-c@example.test', 'Fay Client', '+14165550163')) returning id`).split('\n')[0]!;
  await signInAs(page, 'dispatch', `/staff/jobs/${job}`);

  // the fee starts blocked and says what is missing
  const fees = page.locator('section', { has: page.getByRole('heading', { name: 'Fees and their evidence' }) });
  await fees.getByLabel('What happened').last().fill('Nobody home at 9:00, called twice, waited 20 minutes');
  await fees.getByRole('button', { name: 'Add the fee' }).click();
  await expect(page.getByTestId('fees')).toContainText('Blocked. Still needed: 1 more photo');
  // Dispatch are told in the portal and by email (the definition of done: every event has its notices)
  expect(sql(`select count(*) from app.notification_outbox where template = 'staff_fee_evidence' and vars ->> 'job_number' = 'CG-J-F${tag.slice(-6)}'`)).not.toBe('0');
  expect(sql(`select count(*) from app.alert where code = 'staff_fee_evidence' and title like '%CG-J-F${tag.slice(-6)}%'`)).not.toBe('0');
  expect(sql(`select evidence_status from app.job_charge where job_id = '${job}'`)).toBe('needs_evidence');
  expect(sql(`select count(*) from app.notification_outbox where template = 'client_extra_charge' and to_address = '${tag}-c@example.test'`)).toBe('0');
  await expectAccessible(page, 'the job with a blocked fee');

  // the photo releases it and the client is told
  await page.getByTestId('fees').locator('input[type=file]').setInputFiles({ name: 'door.png', mimeType: 'image/png', buffer: PNG });
  await page.getByTestId('fees').getByRole('button', { name: 'Attach the evidence' }).click();
  await expect.poll(() => sql(`select evidence_status from app.job_charge where job_id = '${job}'`)).toBe('ok');
  expect(sql(`select count(*) from app.notification_outbox where template = 'client_extra_charge' and to_address = '${tag}-c@example.test'`)).toBe('1');

  // a damage claim: opened, photographed twice, decided against the crew
  const claims = page.locator('section', { has: page.getByRole('heading', { name: 'Damage claims' }) });
  await claims.getByLabel(/What was damaged/).fill('A window screen was torn on the east side');
  await claims.getByRole('button', { name: 'Open a claim' }).click();
  await expect(page.getByTestId('claims')).toContainText('0 of 2 photos');
  await page.getByTestId('claims').locator('input[type=file]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }]);
  await page.getByTestId('claims').getByRole('button', { name: 'Add photos' }).click();
  await expect(page.getByTestId('claims')).toContainText('2 of 2 photos');
  await page.getByTestId('claims').getByLabel('Who is liable').selectOption('crew');
  await page.getByTestId('claims').getByLabel('Cost ($)').fill('60');
  await page.getByTestId('claims').getByLabel('Outcome').fill('The crew confirmed the tear happened on the ladder');
  await page.getByTestId('claims').getByRole('button', { name: 'Decide the claim' }).click();
  await expect.poll(() => sql(`select liable || ':' || status from app.damage_claim where job_id = '${job}'`)).toBe('crew:decided');

  // Finance opens a dispute and reads the pack
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const finance = await ctx.newPage();
  await signInAs(finance, 'finance', `/staff/jobs/${job}`);
  const disputes = finance.locator('section', { has: finance.getByRole('heading', { name: 'Disputes' }) });
  await disputes.getByLabel('About').fill('unpaid invoice');
  await disputes.getByRole('button', { name: 'Open a dispute' }).click();
  await finance.waitForURL(/\/staff\/disputes\/[0-9a-f-]{36}$/);
  await expect(finance.getByTestId('dispute-pack')).toContainText('No-show fee');
  await expect(finance.getByTestId('dispute-pack')).toContainText('Damage claims');
  await expectAccessible(finance, 'the dispute pack');
  await finance.getByRole('button', { name: 'Mark as sent' }).click();
  await expect.poll(() => sql(`select status from app.dispute_case where job_id = '${job}'`)).toBe('submitted');
  await finance.goto('/staff/disputes');
  await expect(finance.getByTestId('disputes')).toContainText(`CG-J-F${tag.slice(-6)}`);
  await ctx.close();
});

test('a lead shows its source and a repeat merges; a listing is written and posted', async ({ page }) => {
  test.setTimeout(120_000);
  const tag = unique('src');
  const first = sql(`select public.server('submit_contact', '{"email":"${tag}@example.test","name":"Sam Source","message":"Do you clean gutters","referrer":"https://www.google.com/","utm":{"utm_term":"gutter cleaning ajax"},"landing":"/services/gutter-cleaning"}') ->> 'lead_id'`);
  const second = sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${tag}@example.test","name":"Sam Source","phone":"+1416555${String(1000 + Math.floor(Math.random() * 9000))}","city":"Ajax"}') ->> 'lead_id'`);
  await signInAs(page, 'admin', `/staff/leads/${first}`);
  await expect(page.getByTestId('lead-source')).toContainText('Google search');
  await expect(page.getByTestId('lead-source')).toContainText('gutter cleaning ajax');
  await page.goto(`/staff/leads/${second}`);
  await expect(page.getByTestId('lead-repeat')).toContainText('repeat');
  await expectAccessible(page, 'a repeat lead');
  await page.getByRole('button', { name: 'Merge into the earlier lead' }).click();
  await expect.poll(() => sql(`select merged_into from app.lead where id = '${second}'`)).toBe(first);
  await expect(page).toHaveURL(new RegExp(`/staff/leads/${first}$`));

  await page.goto('/staff/listings');
  await page.getByLabel(/^Where/).selectOption('kijiji');
  await page.getByRole('button', { name: 'Write the draft' }).click();
  await expect(page.getByTestId('listings')).toContainText('For contractors');
  await expect(page.getByTestId('listings').getByLabel('Title').first()).toHaveValue(/crews wanted/);
  await expect(page.getByTestId('listings')).toContainText('utm_campaign=CG-L-');
  await page.getByTestId('listings').getByLabel('Address of the live listing').first().fill('https://listing.example.test/ad/1');
  await page.getByTestId('listings').getByRole('button', { name: 'Mark as posted' }).first().click();
  await expect(page.getByTestId('listings').getByRole('button', { name: 'I renewed it' }).first()).toBeVisible();
  await expectAccessible(page, 'Listings');
});

test('data checks pop up, Work chats writes the tag, and a suspended person only gets the restore page', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const tag = unique('dc');
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas, city, postal) values ('${tag}', 'Crew ${tag}', '${tag}@example.test', '+14165550172', 'onboarding', '{gutter-cleaning}', '{oakville}', 'Pawtucket', '02860') returning id`).split('\n')[0]!;
  await signInAs(page, 'dispatch', `/staff/subcontractors/${crew}`);
  await expect(page.getByTestId('data-check')).toContainText('is not in Ontario');
  await expectAccessible(page, 'a company with a data check');
  await page.goto('/staff/data-checks');
  await expect(page.getByTestId('dc-subs')).toContainText(`Crew ${tag}`);
  await expectAccessible(page, 'Data checks');
  await page.goto('/staff/work-chats');
  await expect(page.getByTestId('member-tag')).toContainText(' - Dispatch');
  await expectAccessible(page, 'Work chats');

  // suspended: only the restore page opens; asking tells the Admins; an Admin restores
  const who = sql(`select id from app.staff where role = 'dispatch' and active order by last_seen_at desc nulls last limit 1`);
  sql(`update app.staff set suspended_at = now(), suspended_reason = 'No use of the portal for 5 days in a row' where id = '${who}'`);
  try {
    await page.goto('/staff/todos');
    await page.waitForURL(/\/staff-restore$/);
    await expect(page.getByRole('heading', { name: 'You no longer have access' })).toBeVisible();
    await expectAccessible(page, 'the restore page');
    await page.getByRole('button', { name: 'Ask for my access back' }).click();
    await expect.poll(() => sql(`select (restore_requested_at is not null)::text from app.staff where id = '${who}'`)).toBe('true');
    const ctx = await browser.newContext({ viewport: page.viewportSize()! });
    const admin = await ctx.newPage();
    await signInAs(admin, 'admin', '/admin/staff-access');
    await admin.getByTestId('suspended').getByRole('button', { name: 'Restore access' }).first().click();
    await expect.poll(() => sql(`select (suspended_at is null)::text from app.staff where id = '${who}'`)).toBe('true');
    await expectAccessible(admin, 'Staff access');
    await ctx.close();
    await page.goto('/staff/todos');
    await expect(page).toHaveURL(/\/staff\/todos$/);
  } finally {
    sql(`update app.staff set suspended_at = null, suspended_reason = null, restore_requested_at = null where id = '${who}'`);
  }
});

// No squished, clipped or overflowing text on any new or changed screen at 320, 375, 768, 1280 and 1440, with a
// screenshot of each (test-results/r48-shots). Long names and long numbers are in the data. Runs once (desktop project).
test('every new or changed screen fits 320, 375, 768, 1280 and 1440, with screenshots', async ({ page, browser }) => {
  test.skip(test.info().project.name.includes('phone'), 'one run sets every width itself');
  test.setTimeout(420_000);
  const tag = unique('fit');
  const long = 'Bartholomew-Maximilian Featherstonehaugh-Cholmondeley Exterior Maintenance and Landscaping Services Incorporated';
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas, city, postal) values ('${tag}', '${long}', '${tag}@example.test', '12345', 'active', '{gutter-cleaning}', '{oakville}', 'Pawtucket', '02860') returning id`).split('\n')[0]!;
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, scheduled_date, fleet_id, customer_id)
    values ('CG-J-X${tag.slice(-6)}', '${tag}-c@example.test', '{"line1":"12345 Saint-Jean-Baptiste-de-la-Salle Boulevard, Unit 1234567","city":"Oakville","postal":"L6H 1A1"}', 'gutter_cleaning', 'completed', 123456.78, (now() at time zone 'America/Toronto')::date, '${crew}',
    app.customer_for('${tag}-c@example.test', '${long}', '+14165550165')) returning id`).split('\n')[0]!;
  const lead = sql(`select public.server('submit_contact', '{"email":"${tag}-l@example.test","name":"${long}","message":"Nettoyage des gouttieres et des fenetres, s il vous plait","referrer":"https://www.google.com/","landing":"/services/gutter-cleaning/a-very-long-landing-page-address-that-keeps-going-and-going"}') ->> 'lead_id'`);
  await signInAs(page, 'admin', `/staff/jobs/${job}`);
  const fees = page.locator('section', { has: page.getByRole('heading', { name: 'Fees and their evidence' }) });
  await fees.getByRole('button', { name: 'Add the fee' }).click();
  await expect(page.getByTestId('fees')).toContainText('Blocked');
  const claims = page.locator('section', { has: page.getByRole('heading', { name: 'Damage claims' }) });
  await claims.getByLabel(/What was damaged/).fill('Une moustiquaire de fenetre a ete dechiree du cote est de la maison pendant le nettoyage');
  await claims.getByRole('button', { name: 'Open a claim' }).click();
  await expect(page.getByTestId('claims')).toContainText('0 of 2 photos');
  const dispute = sql(`select (public.door((select id from app.staff where role = 'admin' and active order by last_seen_at desc nulls last limit 1), 'aal2', 'staff_do', 'dispute_case_open', '{"job_id":"${job}","variant":"small_claims","reason":"unpaid invoice 1234567890","amount":"123456.78"}')) ->> 'id'`);
  sql(`select public.door((select id from app.staff where role = 'admin' and active order by last_seen_at desc nulls last limit 1), 'aal2', 'staff_do', 'listing_draft', '{"service":"gutter-cleaning","audience":"customer","channel":"facebook_marketplace"}')`);
  const staffPages = [`/staff/jobs/${job}`, `/staff/leads/${lead}`, `/staff/subcontractors/${crew}`, '/staff/listings', '/staff/disputes', `/staff/disputes/${dispute}`, '/staff/data-checks', '/staff/work-chats', '/staff/alerts', '/admin/staff-access'];
  const publicPages = ['/', '/become-a-subcontractor', '/quote', '/contact'];
  const anon = await (await browser.newContext()).newPage();
  await anon.addInitScript(() => localStorage.setItem('cg_cookies', 'essential'));
  for (const width of [320, 375, 768, 1280, 1440]) {
    for (const [p, list] of [[page, staffPages], [anon, publicPages]] as const) {
      await p.setViewportSize({ width, height: 900 });
      for (const path of list) {
        await p.goto(path, { waitUntil: 'networkidle' });
        // nothing runs past the right edge; a failure names the elements that do
        const wide = await p.evaluate(() => { const w = document.documentElement.clientWidth; if (document.documentElement.scrollWidth - w <= 1) return [];
          return [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > w + 1 && (e as HTMLElement).offsetParent).filter((e, _i, all) => !all.some((o) => o !== e && e.contains(o)))
            .slice(0, 4).map((e) => `${e.tagName.toLowerCase()}[${e.getAttribute('name') ?? ''}] to ${Math.round(e.getBoundingClientRect().right)} "${(e.textContent ?? '').trim().slice(0, 30)}"`); });
        expect(wide, `sideways scroll on ${path} at ${width}`).toEqual([]);
        // no button or pill whose words are cut off
        const clipped = await p.evaluate(() => [...document.querySelectorAll('main button, main a, main h1, main h2, main [class*="rounded-full"]')].filter((e) => (e as HTMLElement).offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible')
          .map((e) => (e.textContent ?? '').trim().slice(0, 40)).slice(0, 5));
        expect(clipped, `clipped text on ${path} at ${width}`).toEqual([]);
        await p.screenshot({ path: `test-results/r48-shots/${width}${path.replace(/[^a-z0-9]+/gi, '_').slice(0, 60) || '_home'}.png`, fullPage: true });
      }
    }
  }
  await anon.context().close();
});
