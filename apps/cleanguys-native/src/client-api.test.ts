import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DONE_JOB, addressLine, dateTo, homeParts, isDay, jobStep, longDay, makeClientApi, quoteMissing, nextVisit, answersFor, asksFor, askWords, detailRows, giftChoices, rangeText, sentBy, toPay } from './api/client.ts';
import { matchLink } from './links.ts';
import { links } from './slices/client-links.ts';

const calls: Array<[string, string, string, unknown]> = [];
const api = makeClientApi((async (who: string, m: string, p: string, b?: unknown) => { calls.push([who, m, p, b]); return { ok: true, data: {} }; }) as never);

test('link routes go out public, account routes as the client, tokens are encoded', async () => {
  calls.length = 0;
  await api.quote('abc/../x'); await api.account(); await api.signNow('t', { signed_name: 'A', consent: true, content: 'h' }); await api.jobCancel('j1', 500, 'r');
  assert.deepEqual(calls.map((c) => [c[0], c[1], c[2]]), [['public', 'GET', '/client/quote/abc%2F..%2Fx'], ['client', 'GET', '/client/account'], ['public', 'POST', '/client/sign/t'], ['client', 'POST', '/client/jobs/j1/cancel']]);
  assert.deepEqual(calls[3]![3], { fee: 500, reason: 'r', confirm: true });
});
test('the home parts are the website filters', () => {
  const a = { quotes: [{ open: true }, { open: false }], jobs: [{ status: 'scheduled' }, { status: 'paid' }], owed: [{ cents: 5000 }, { cents: 250 }] } as never;
  const h = homeParts(a);
  assert.equal(h.quotes.length, 1); assert.equal(h.jobs.length, 1); assert.equal(h.owed.length, 2); assert.equal(h.total, 5250);
  assert.ok(DONE_JOB.has('cancelled'));
});
test('dates, steps and addresses read as the site writes them', () => {
  assert.equal(longDay('2026-11-20'), 'Friday, November\u00a020'); assert.equal(longDay(null), ''); assert.equal(longDay('2026-12-25T00:11:00Z'), 'Thursday, December\u00a024');
  assert.equal(dateTo('2026-11-08T15:00:00Z'), 'Nov 8, 2026');
  assert.ok(isDay('2026-12-04')); assert.ok(!isDay('soon')); assert.ok(!isDay('2026-13-45'));
  const steps = ['quote_accepted', 'scheduled', 'en_route', 'in_progress', 'completed', 'paid'];
  assert.equal(jobStep('assigned', steps), 1); assert.equal(jobStep('invoiced', steps), 4); assert.equal(jobStep('cancelled', steps), -1);
  assert.equal(addressLine({ line1: '1 Main St', city: 'Ajax' }), '1 Main St, Ajax'); assert.equal(addressLine(null), '');
});
test('the signed-out quote form says what is missing', () => {
  assert.deepEqual(quoteMissing({ name: '', phone: '', email: '', services: [] }).length, 3);
  assert.deepEqual(quoteMissing({ name: 'Dana', phone: '', email: 'a@b.ca', services: ['x'] }), []);
});
test('every private link opens its screen', () => {
  for (const [path, screen, params] of [['/q/abc', 'ClientQuote', { token: 'abc' }], ['/pay/xyz', 'ClientPay', { token: 'xyz' }], ['/invoice/i1', 'ClientInvoice', { token: 'i1' }], ['/sign/s1?q=t', 'ClientSign', { q: 't', token: 's1' }],
    ['/review/r1', 'ClientReview', { token: 'r1' }], ['/tip/t1', 'ClientTip', { token: 't1' }], ['/my-request/m1', 'MyRequest', { token: 'm1' }], ['/account/jobs/j9', 'ClientJob', { id: 'j9' }], ['/quote?code=CGabc123', 'ClientQuoteForm', { code: 'CGabc123' }], ['/account/settings', 'AccountSettings', {}],
    ['/account/documents', 'ClientDocuments', {}], ['/gift-cards', 'GiftCards', {}], ['/refer/r9', 'MyReferrals', { token: 'r9' }]] as const) {
    assert.deepEqual(matchLink(path, links), { screen, params }, path);
  }
  assert.equal(matchLink('/account/jobs', links), null);
});
test('the next visit is the one under way, else the soonest from today', () => {
  const j = (id: string, status: string, date: string | null) => ({ id, job_number: id, status, service: 'x', date, preferred_date: null, total_cents: 0 });
  assert.equal(nextVisit({ jobs: [j('a', 'scheduled', '2026-12-30'), j('b', 'assigned', '2026-12-26'), j('c', 'scheduled', '2026-12-01'), j('d', 'quote_accepted', null)] }, '2026-12-24')?.id, 'b');
  assert.equal(nextVisit({ jobs: [j('b', 'assigned', '2026-12-26'), j('e', 'in_progress', '2026-12-24')] }, '2026-12-24')?.id, 'e');
  assert.equal(nextVisit({ jobs: [j('p', 'paid', '2026-12-26')] }, '2026-12-24'), null);
});

test('the pay button asks for what the card is charged: less what a gift card paid', () => {
  assert.equal(toPay({ deposit_cents: 28250, gift_cents: 7500 }), 20750);
  assert.equal(toPay({ deposit_cents: 28250 }), 28250);
  assert.equal(toPay({ deposit_cents: 28250, gift_cents: 7500, deposit_left_cents: 10000 }), 10000);
});
const ASKS = [{ key: 'storeys', label: 'Storeys', options: [{ value: '2', label: '2 storeys' }] }, { key: 'lot', label: 'Size of the yard', options: [{ value: 'small', label: 'Small' }] }] as never;
test('a request asks once for what its services need, and drops an answer nothing asks for', () => {
  const o = { services: [{ slug: 'a', name: 'A', asks: ['storeys'] }, { slug: 'b', name: 'B', asks: ['storeys', 'lot'] }], asks: ASKS } as never;
  assert.deepEqual(asksFor(o, ['a', 'b']).map((q) => q.key), ['storeys', 'lot']); assert.deepEqual(asksFor(o, []), []);
  const one = asksFor(o, ['a']);
  assert.deepEqual(answersFor(one, { storeys: '2', lot: 'small' } as never), { storeys: '2' });
  assert.deepEqual(detailRows(ASKS, { storeys: '2' } as never), [['Storeys', '2 storeys']]);
  assert.equal(askWords(ASKS, ['storeys', 'lot'] as never), 'storeys and size of the yard');
});
test('a price range and the gift card amounts read in dollars', () => {
  assert.equal(rangeText(18000, 124050), '$180 to $1,240.50');
  assert.equal(rangeText(15000, 15000), '$150', 'a set price is one number');
  assert.deepEqual(giftChoices({ min_cents: 5000, max_cents: 10000 } as never), [50, 100]);
});
test('a link that opens the app keeps who sent the client', () => {
  assert.deepEqual(sentBy('https://cleanguys.ca/quote?utm=x&ref=ab12cd'), { ref: 'AB12CD' });
  assert.deepEqual(sentBy('https://cleanguys.ca/?friend=ABCD2345#top'), { friend: 'ABCD2345' });
  assert.deepEqual(sentBy('https://cleanguys.ca/quote?ref=<script>'), {}); assert.deepEqual(sentBy(null), {});
});
