import { test, expect } from 'vitest';
import { busyReason, guarded } from '@/lib/sitemap-guard';

test('a sitemap that cannot be made names why: timeout, database or error', () => {
  expect(busyReason({ message: 'canceling statement due to statement timeout', code: '57014' })).toBe('timeout');
  expect(busyReason({ message: 'the database call gave up' })).toBe('timeout');
  expect(busyReason({ message: 'relation does not exist', code: '42P01' })).toBe('database');
  expect(busyReason(new TypeError('x is undefined'))).toBe('error');
  expect(busyReason(null)).toBe('error');
});
test('a failing sitemap answers 503 with Retry-After and its reason, a good one passes through', async () => {
  const log = console.error; const lines: string[] = []; console.error = (m: string) => { lines.push(m); };
  try {
    const bad = await guarded(async () => { throw Object.assign(new Error('statement timeout'), { code: '57014' }); });
    expect(bad.status).toBe(503); expect(bad.headers.get('retry-after')).toBe('120'); expect(bad.headers.get('x-cleanguys-reason')).toBe('timeout');
    expect(lines[0]).toContain('sitemap /sitemap.xml failed: timeout');
  } finally { console.error = log; }
  expect((await guarded(async () => new Response('ok'))).status).toBe(200);
});
