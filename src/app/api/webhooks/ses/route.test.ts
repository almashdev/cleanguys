import { beforeEach, expect, it, vi } from 'vitest';
// A bounce reaches the database; an unsigned, foreign or old notice does not, and a subscription is confirmed at Amazon only.
const m = vi.hoisted(() => ({ ok: true, message: {} as Record<string, unknown>, server: vi.fn(), verify: vi.fn() }));
vi.mock('@almash/kit/email', async (orig) => ({ ...(await orig<object>()), verifySns: m.verify }));
vi.mock('@/lib/db', () => ({ server: m.server }));
import { POST } from './route';

const TOPIC = 'arn:aws:sns:ca-central-1:1:mail';
const bounce = JSON.stringify({ eventType: 'Bounce', mail: { messageId: 'm' }, bounce: { bounceType: 'Permanent', bouncedRecipients: [{ emailAddress: 'gone@example.test' }] } });
const send = async (message: Record<string, unknown>) => { m.message = message; return (await POST(new Request('https://example.test/api/webhooks/ses', { method: 'POST', body: '{}' }))).status; };
beforeEach(() => { process.env.SES_EVENTS_TOPIC_ARN = TOPIC; m.ok = true; m.server.mockReset(); m.verify.mockReset().mockImplementation(async () => (m.ok ? { ok: true, message: m.message } : { ok: false })); });

it('is shut without a topic, and refuses what is not signed for it', async () => {
  m.ok = false;
  expect(await send({})).toBe(403);
  expect(m.verify).toHaveBeenCalledWith('{}', { topicArn: TOPIC });
  delete process.env.SES_EVENTS_TOPIC_ARN;
  expect(await send({})).toBe(503);
  expect(m.server).not.toHaveBeenCalled();
});
it('a fresh bounce reaches the database, an old one does not', async () => {
  expect(await send({ Type: 'Notification', Timestamp: new Date().toISOString(), Message: bounce })).toBe(200);
  expect(m.server.mock.calls).toEqual([['mail_event', { events: [{ kind: 'bounce', email: 'gone@example.test', message_id: 'm' }] }]]);
  expect(await send({ Type: 'Notification', Timestamp: new Date(Date.now() - 2 * 3_600_000).toISOString(), Message: bounce })).toBe(403);
  expect(await send({ Type: 'Notification', Message: bounce })).toBe(403);
  expect(m.server).toHaveBeenCalledTimes(1);
});
it('confirms a subscription at Amazon and nowhere else', async () => {
  const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('ok')), Timestamp = new Date().toISOString();
  expect(await send({ Type: 'SubscriptionConfirmation', Timestamp, SubscribeURL: 'http://169.254.169.254/latest' })).toBe(403);
  expect(f).not.toHaveBeenCalled();
  expect(await send({ Type: 'SubscriptionConfirmation', Timestamp, SubscribeURL: 'https://sns.ca-central-1.amazonaws.com/?Action=ConfirmSubscription' })).toBe(200);
  f.mockRestore();
});
