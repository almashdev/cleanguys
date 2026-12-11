import { describe, expect, it } from 'vitest';
import { readBody } from './respond';

describe('readBody', () => {
  const post = (body: BodyInit, headers: Record<string, string> = {}) => new Request('https://x.test/api/m/v1/a', { method: 'POST', body, headers, duplex: 'half' } as RequestInit);
  it('reads a body under the cap', async () => { expect(await readBody(post('{"a":1}'), 100)).toBe('{"a":1}'); });
  it('stops at the cap on the bytes that arrive, whatever the content-length says', async () => {
    expect(await readBody(post('x'.repeat(101)), 100)).toBeNull();
    const chunks = new ReadableStream({ start(c) { for (let i = 0; i < 5; i++) c.enqueue(new TextEncoder().encode('x'.repeat(40))); c.close(); } });
    expect(await readBody(post(chunks), 100)).toBeNull();
    expect(await readBody(post('{}', { 'content-length': '5000' }), 100)).toBeNull();
  });
});
