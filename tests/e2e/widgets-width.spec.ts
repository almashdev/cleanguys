import { execFileSync } from 'node:child_process';
import { test } from '@playwright/test';
import { signInAs } from './helpers';

// REQ-055: What's new and Report a bug fit a 360 px phone, for every staff role. The kit script opens /staff at 360 and 1440
// with the session cookie, opens both dialogs and fails on any part past the window. It opens both widths itself, so only
// the desktop project runs it.
for (const role of ['admin', 'sales', 'dispatch', 'finance'] as const) {
  test(`${role}: What's new and Report a bug fit a phone (kit portal-widgets-width)`, async ({ page, context }, info) => {
    test.skip(info.project.name !== 'desktop-1440', 'the script opens both widths itself');
    test.setTimeout(120_000);
    await signInAs(page, role);
    const cookie = (await context.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
    try {
      execFileSync('node', ['node_modules/@almash/kit/bin/portal-widgets-width.mjs', '--page', '/staff'], {
        env: { ...process.env, BASE_URL: info.project.use.baseURL ?? 'http://localhost:3103', PORTAL_COOKIE: cookie }, encoding: 'utf8', stdio: 'pipe'
      });
    } catch (e) {
      const x = e as { stdout?: string; stderr?: string };
      throw new Error(`portal-widgets-width failed for ${role}:\n${x.stdout ?? ''}${x.stderr ?? ''}`);
    }
  });
}
