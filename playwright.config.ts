import { defineConfig } from '@playwright/test';

// End to end at 375 and 1440 wide against the production build (scripts/serve-local.sh) with the kit's fake hub
// (tests/tools/fake-hub.mjs). No retries: a test that passes only on a retry is a failure to fix.
const base = process.env.E2E_BASE ?? 'http://localhost:3103';
// an ordinary browser's name: until a bot check key is set, the public forms refuse a headless one (kit fromOwnPage)
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const use = { baseURL: base, userAgent: UA, locale: 'en-CA', channel: process.env.E2E_CHANNEL ?? 'chrome', launchOptions: { args: ['--no-sandbox', '--host-resolver-rules=MAP *.wl.test 127.0.0.1'] } };
// partner sites (white label) answer on their own host names: *.wl.test resolves to the local server
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 45_000,
  reporter: [['list']],
  projects: [
    { name: 'phone-375', use: { ...use, viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true } },
    { name: 'desktop-1440', use: { ...use, viewport: { width: 1440, height: 900 } } }
  ]
});
