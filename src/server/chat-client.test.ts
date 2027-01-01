import { expect, test, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { fromClient } from './chat';
import { appDevice, deviceLabel } from './sign-in-device';

const me = { email: 'rory@example.test', name: 'Rory Points' };
test('a signed-in client opens the chat as themselves, whatever the page says', () => {
  expect(fromClient({ action: 'open', email: 'other@example.test', page: '/chat' }, me)).toEqual({ action: 'open', page: '/chat', name: 'Rory Points', email: 'rory@example.test' });
});
test('a visitor and every other action stay as they came', () => {
  expect(fromClient({ action: 'open', page: '/' }, null)).toEqual({ action: 'open', page: '/' });
  expect(fromClient({ action: 'send', text: 'Hi' }, me)).toEqual({ action: 'send', text: 'Hi' });
});
test('a device is named in plain words, and only a real app value is kept', () => {
  expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36')).toBe('Chrome on Windows');
  expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1')).toBe('Safari on an iPhone or iPad');
  expect(deviceLabel('curl/8')).toBe('');
  expect(appDevice('x').device).toBe('');
});
