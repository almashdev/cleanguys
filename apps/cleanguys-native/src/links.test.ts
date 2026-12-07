import test from 'node:test';
import assert from 'node:assert/strict';
import { matchLink } from './links.ts';

const L = { '/account/jobs/:id': 'Job', '/account': 'AccountHome', '/get/*': 'Landing' };
test('matches a pattern and keeps its params', () => assert.deepEqual(matchLink('/account/jobs/abc?x=1', L), { screen: 'Job', params: { id: 'abc' } }));
test('exact paths do not match longer ones', () => assert.equal(matchLink('/account/jobs', L), null));
test('a star keeps the rest', () => assert.deepEqual(matchLink('/get/a/b', L), { screen: 'Landing', params: { rest: 'a/b' } }));
test('the home path matches', () => assert.deepEqual(matchLink('/account', L), { screen: 'AccountHome', params: {} }));
