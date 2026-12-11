import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextDays, openTarget, pageRequest, publicApi, quoteProblems, searchItems } from './api/public.ts';
import { createApi } from './api.ts';

test('a site path becomes its page request', () => {
  assert.equal(pageRequest('/'), '/pages/home');
  assert.equal(pageRequest('/services'), '/pages/services');
  assert.equal(pageRequest('/services/window-cleaning/toronto'), '/pages/services/window-cleaning/toronto');
  assert.equal(pageRequest('/get/window-cleaning/house/in/toronto'), '/pages/get?p=window-cleaning%2Fhouse%2Fin%2Ftoronto');
  assert.equal(pageRequest('/versus/gutter-cleaning/window-cleaning'), '/pages/versus?p=gutter-cleaning%2Fwindow-cleaning');
  assert.equal(pageRequest('/unsubscribe?done=1'), '/pages/unsubscribe?done=1');
  assert.equal(pageRequest('/wl/pro.example.ca/services/windows'), '/pages/wl/pro.example.ca/services/windows');
});
test('a path that is no public page has no request', () => {
  assert.equal(pageRequest('/account/jobs'), null);
  assert.equal(pageRequest('/get'), null);
  assert.equal(pageRequest('/services/a b'), null);
  assert.equal(pageRequest('/wl'), null);
  assert.equal(pageRequest('/pages'), null);
});
test('links open a screen, a section, a phone or an outside address', () => {
  const links = { '/services/:service': 'ServiceDetail', '/account/login': 'ClientLogin' };
  const screens = { ServiceDetail: 1, ClientLogin: 1, Home: 1, QuoteRequest: 1 };
  assert.deepEqual(openTarget('/services/gutter-cleaning', links, screens), { kind: 'screen', screen: 'ServiceDetail', params: { service: 'gutter-cleaning' } });
  assert.deepEqual(openTarget('https://cleanguys.ca/services/gutter-cleaning', links, screens), { kind: 'screen', screen: 'ServiceDetail', params: { service: 'gutter-cleaning' } });
  assert.deepEqual(openTarget('#quote', links, screens), { kind: 'anchor', id: 'quote' });
  assert.deepEqual(openTarget('tel:+16475753377', links, screens), { kind: 'external', url: 'tel:+16475753377' });
  assert.deepEqual(openTarget('https://almash.ca/careers/1', links, screens), { kind: 'external', url: 'https://almash.ca/careers/1' });
  assert.deepEqual(openTarget('/', links, screens), { kind: 'screen', screen: 'Home', params: {} });
  assert.deepEqual(openTarget('/quote?type=commercial', links, screens), { kind: 'screen', screen: 'QuoteRequest', params: { type: 'commercial' } });
  assert.equal(openTarget('/nowhere', links, screens).kind, 'none');
  assert.equal(openTarget('javascript:alert(1)', links, screens).kind, 'none');
  assert.equal(openTarget('http://insecure.test/', links, screens).kind, 'none');
});
test('search finds every word, title first', () => {
  const items = [{ t: 'Gutter Cleaning', s: 'Gutters for homes', h: '/services/gutter-cleaning', g: 'services' }, { t: 'FAQ', s: 'Do you clean gutters', h: '/faq', g: 'help', w: 'questions' }];
  assert.equal(searchItems(items, 'gutter')[0]!.t, 'Gutter Cleaning');
  assert.equal(searchItems(items, 'gutter questions').length, 1);
  assert.equal(searchItems(items, 'zzz').length, 0);
  assert.equal(searchItems(items, '  ').length, 2);
});
test('the date list starts tomorrow and counts days', () => {
  const d = nextDays(new Date('2026-12-07T15:00:00Z'), 3);
  assert.deepEqual(d.map((x) => x.value), ['2026-12-08', '2026-12-09', '2026-12-10']);
  assert.match(d[0]!.label, /Dec/);
});
test('the quote form names what is missing', () => {
  assert.deepEqual(quoteProblems({ name: 'A', phone: '', email: '', service: '' }), ['Add your full name.', 'Add a phone number or an email address.', 'Choose the service you need.']);
  assert.deepEqual(quoteProblems({ name: 'Ana Li', phone: '', email: 'a@b.ca', service: 'snow-removal' }), []);
});
test('page and form calls carry no token and use the public routes', async () => {
  const seen: Array<{ url: string; method: string; headers: Record<string, string>; body?: string }> = [];
  const f = async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { seen.push({ url, ...init }); return { status: 200, json: async () => ({ ok: true, data: { message: 'ok' } }) }; };
  const api = createApi('https://cleanguys.ca/api/m/v1', 1, { get: async () => 'c.l.i', refresh: async () => null }, f);
  const p = publicApi(api.call);
  await p.page('/faq'); await p.contact({ name: 'A', email: 'a@b.ca', phone: '', message: 'hello there' });
  assert.equal(seen[0]!.url, 'https://cleanguys.ca/api/m/v1/pages/faq');
  assert.equal(seen[1]!.url, 'https://cleanguys.ca/api/m/v1/public/contact');
  assert.equal(seen[1]!.method, 'POST');
  assert.equal(seen.every((x) => x.headers.authorization === undefined), true);
  const miss = await p.page('/account/jobs');
  assert.equal(miss.ok, false);
});
