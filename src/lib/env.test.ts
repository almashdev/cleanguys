import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
const load = async (appEnv: string) => {
  vi.stubEnv('APP_ENV', appEnv); vi.stubEnv('ALLOW_HEADLESS', '1'); vi.resetModules();
  return (await import('./env')).env;
};

it('the test switch for headless browsers never works in production', async () => {
  expect((await load('production')).allowHeadless).toBe(false);
  expect((await load('test')).allowHeadless).toBe(true);
});
