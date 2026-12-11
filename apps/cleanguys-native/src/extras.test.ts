import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type ChatState, CHAT, applyTracking, askContact, chatTitle, contactBody, emptyChat, extrasApi, mergeChat, shownMessages, validChatToken } from './api/extras.ts';
import { createApi } from './api.ts';

const T = 'a'.repeat(64);
test('new messages are added once, the last id moves and unread counts only while closed', () => {
  let s = { ...emptyChat(T) };
  s = mergeChat(s, { ok: true, status: 'ai', messages: [{ id: 1, sender: 'ai', body: 'Hi' }, { id: 2, sender: 'visitor', body: 'Hello' }] }, false);
  assert.equal(s.last, 2); assert.equal(s.unread, 1); assert.equal(s.msgs.length, 2);
  s = mergeChat(s, { ok: true, messages: [{ id: 2, sender: 'visitor', body: 'Hello' }, { id: 3, sender: 'staff', body: 'Joining', staff: 'Sam' }], agent: 'Sam' }, true);
  assert.equal(s.msgs.length, 3); assert.equal(s.unread, 0); assert.equal(s.agent, 'Sam'); assert.equal(chatTitle(s.agent), 'Sam from CleanGuys');
});
test('a typed message that is not yet saved (a negative id) is replaced by the saved ones', () => {
  let s: ChatState = { ...emptyChat(T), msgs: [{ id: 1, sender: 'ai', body: 'Hi' }, { id: -5, sender: 'visitor', body: 'Hello' }], last: 1 };
  s = mergeChat(s, { ok: true, messages: [{ id: 2, sender: 'visitor', body: 'Hello' }] }, true);
  assert.deepEqual(s.msgs.map((m) => m.id), [1, 2]);
});
test('a conversation the server does not know is forgotten and a plain failure changes nothing', () => {
  const s = { ...emptyChat(T), last: 4 };
  assert.equal(mergeChat(s, { ok: false, error: 'not_found' }, true).token, null);
  assert.equal(mergeChat(s, { ok: false, error: 'server' }, true).token, T);
});
test('status words, typing and the contact box follow the site widget', () => {
  const s = mergeChat({ ...emptyChat(T), msgs: [{ id: 1, sender: 'ai', body: 'a' }, { id: 2, sender: 'visitor', body: 'b' }], last: 2 }, { ok: true, status: 'waiting', staff_typing: true, has_contact: false }, true);
  assert.equal(s.status, 'waiting'); assert.equal(s.typing, true); assert.equal(askContact(s), true);
  assert.equal(askContact({ ...s, hasContact: true }), false); assert.equal(askContact({ ...s, token: null }), false);
  assert.deepEqual(shownMessages([{ id: 1, sender: 'system', body: 'x' }, { id: 2, sender: 'ai', body: 'y' }]).map((m) => m.id), [2]);
  assert.deepEqual(contactBody('a@b.ca'), { email: 'a@b.ca' }); assert.deepEqual(contactBody('555 0100'), { phone: '555 0100' });
  assert.equal(CHAT.waiting, 'A team member will join soon.');
});
test('only a 64 character hex token is kept', () => { assert.equal(validChatToken(T), true); assert.equal(validChatToken('nope'), false); assert.equal(validChatToken(null), false); });
test('a deep link keeps a referral that is a uuid and the three tracked tags, capped', () => {
  const from = '11111111-2222-4333-8444-555555555555';
  assert.deepEqual(applyTracking({ from, utm_source: 'mail', utm_medium: 'email', utm_campaign: 'c'.repeat(200), evil: 'x' }), { from, utm: { utm_source: 'mail', utm_medium: 'email', utm_campaign: 'c'.repeat(80) } });
  assert.deepEqual(applyTracking({ from: 'not-a-uuid' }), { from: '', utm: {} }); assert.deepEqual(applyTracking(undefined), { from: '', utm: {} });
});
test('the widget calls use the site routes and the right person', async () => {
  const seen: Array<{ url: string; auth: string | undefined; body?: string }> = [];
  const api = createApi('https://x.test/api/m/v1', 1, { get: async (w) => (w === 'staff' ? 's'.repeat(43) : null), refresh: async () => null }, async (url, init) => { seen.push({ url, auth: init.headers.authorization, body: init.body }); return { status: 200, json: async () => ({ ok: true, data: {} }) }; });
  const x = extrasApi(api.call);
  await x.chat({ action: 'poll', token: T, after: 3 }); await x.cookieChoice('v', 'essential'); await x.referral('a b'); await x.guideState('staff'); await x.guideDo('client', { op: 'pref', on: true }); await x.chat({ action: 'open', vid: 'v' });
  assert.deepEqual(seen.map((c) => c.url.replace('https://x.test/api/m/v1', '')), ['/chat', '/public/cookie-choice', '/public/referral/a%20b', '/guide-me', '/guide-me?as=client', '/chat/open']);
  assert.equal(seen[0]!.auth, undefined); assert.equal(seen[3]!.auth, `Bearer ${'s'.repeat(43)}`);
  assert.equal(JSON.parse(seen[1]!.body!).choice, 'essential');
});
