import test from 'node:test';
import assert from 'node:assert/strict';
import { alertPath, matchLink } from './links.ts';

const L = { '/account/jobs/:id': 'Job', '/account': 'AccountHome', '/get/*': 'Landing' };
test('matches a pattern and keeps its params', () => assert.deepEqual(matchLink('/account/jobs/abc?x=1', L), { screen: 'Job', params: { x: '1', id: 'abc' } }));
test('exact paths do not match longer ones', () => assert.equal(matchLink('/account/jobs', L), null));
test('a star keeps the rest', () => assert.deepEqual(matchLink('/get/a/b', L), { screen: 'Landing', params: { rest: 'a/b' } }));
test('the home path matches', () => assert.deepEqual(matchLink('/account', L), { screen: 'AccountHome', params: {} }));
test('the query string comes along, and a path part wins over a query key of the same name', () => {
  assert.deepEqual(matchLink('/account/jobs/abc?from=x&utm_source=mail', L), { screen: 'Job', params: { from: 'x', utm_source: 'mail', id: 'abc' } });
  assert.deepEqual(matchLink('/account/jobs/abc?id=evil', L), { screen: 'Job', params: { id: 'abc' } });
  assert.deepEqual(matchLink('/account?utm_campaign=a%20b#top', L), { screen: 'AccountHome', params: { utm_campaign: 'a b' } });
});
test('a long query value is cut and a path with no query is as before', () => {
  assert.equal(matchLink(`/account?x=${'a'.repeat(900)}`, L)!.params.x!.length, 300);
  assert.deepEqual(matchLink('/get/a/b', L), { screen: 'Landing', params: { rest: 'a/b' } });
});
test('a tapped alert opens only pages of this site', () => {
  assert.equal(alertPath({ url: '/account/jobs/1' }), '/account/jobs/1'); assert.equal(alertPath({ url: 'https://cleanguys.ca/q/abc?x=1' }), '/q/abc?x=1'); assert.equal(alertPath({ url: 'https://cleanguys.ca' }), '/');
  for (const bad of ['https://example.test/a', 'https://cleanguys.ca.example.test/a', '//example.test', 'javascript:1', '']) assert.equal(alertPath({ url: bad }), null);
  assert.equal(alertPath(undefined), null); assert.equal(alertPath({ url: 3 }), null);
});
