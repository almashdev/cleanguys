import { beforeEach, expect, test, vi } from 'vitest';
const m = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]>, owner: null as string | null }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({ server: async (name: string, p: Record<string, unknown>) => {
  m.calls.push([name, p]);
  if (name === 'chat_mine') return m.owner === null || m.owner === p.client;
  return name === 'kit_chat_open' ? { ok: true, token: 'a'.repeat(64), messages: [] } : { ok: true, messages: [{ id: 1, sender: 'staff', body: 'Hi Rory' }] };
} }));
vi.mock('./facts', () => ({ facts: async () => ({ support_phone: '', support_email: '', hours_line: '' }), phoneDisplay: () => '', siteKnown: async () => [{ ask: 'Do you clean inside?', answer: 'Yes.' }] }));
vi.mock('./request', () => ({ rateKey: async () => 'k' }));
vi.mock('./site-ai', () => ({ siteAi: () => null }));
vi.mock('@/features/chat/brand', () => ({ cleanguysChat: (d: object) => d }));
import { chatBrand, chatVisitor } from './chat';
import { forgetChat } from '@/features/chat/forget';
import { appDevice, deviceLabel } from './sign-in-device';

const token = 'b'.repeat(64), h = new Headers();
beforeEach(() => { m.calls.length = 0; m.owner = null; });
test('a signed-in client opens the chat as themselves, whatever the page says', async () => {
  await chatVisitor({ action: 'open', email: 'other@example.test', name: 'Somebody', client: 'x@example.test', page: '/' }, h, 'rory@example.test');
  expect(m.calls.at(-1)![1].p).toMatchObject({ client: 'rory@example.test', name: undefined, email: undefined });
});
test('a visitor cannot name a client', async () => {
  await chatVisitor({ action: 'open', client: 'rory@example.test', page: '/' }, h, null);
  expect(m.calls.at(-1)![1].p).not.toHaveProperty('client');
});
test('every action on a client\'s chat is refused to anybody else, before it is read or written', async () => {
  m.owner = 'rory@example.test';
  for (const action of ['poll', 'typing', 'taste', 'send', 'contact', 'person']) for (const who of [null, 'sam@example.test']) {
    m.calls.length = 0;
    expect(await chatVisitor({ action, token, text: 'Hi', email: 'sam@example.test' }, h, who), action).toEqual({ ok: false, error: 'not_found' });
    expect(m.calls.map((c) => c[0])).toEqual(['chat_mine']);
  }
  expect(await chatVisitor({ action: 'poll', token }, h, 'rory@example.test')).toMatchObject({ ok: true });
});
test('the chat and the agents\' first answer know what an Admin allowed on the site', async () => {
  expect(await chatBrand()).toMatchObject({ known: [{ ask: 'Do you clean inside?', answer: 'Yes.' }] });
});
test('the browser lets go of the chat', () => {
  const box = new Map([['ak_chat', token]]);
  vi.stubGlobal('localStorage', { removeItem: (k: string) => box.delete(k) });
  forgetChat(); vi.unstubAllGlobals();
  expect(box.size).toBe(0);
});
test('a device is named in plain words, and only a real app value is kept', () => {
  expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36')).toBe('Chrome on Windows');
  expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1')).toBe('Safari on an iPhone or iPad');
  expect(deviceLabel('curl/8')).toBe('');
  expect(appDevice('x').device).toBe('');
});
