import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
const load = async (appEnv: string) => {
  vi.stubEnv('APP_ENV', appEnv); for (const k of ['ALLOW_HEADLESS', 'INSECURE_COOKIES']) vi.stubEnv(k, '1'); vi.stubEnv('EMAIL_PROVIDER', 'fake'); vi.stubEnv('NODE_ENV', 'production'); vi.resetModules();
  return (await import('./env')).env;
};

it('the switches for tests never work in production', async () => {
  expect(await load('production')).toMatchObject({ allowHeadless: false, secureCookies: true, emailProvider: 'live' });
  expect(await load('test')).toMatchObject({ allowHeadless: true, secureCookies: false, emailProvider: 'fake' });
});

it('the image of the live site says it is the live site', () => {
  expect(readFileSync('infra/Dockerfile', 'utf8')).toMatch(/^ENV .*\bAPP_ENV=production\b/m);
});
