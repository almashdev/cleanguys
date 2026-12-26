import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEEP, STRIP } from './kept.ts';

const kept = (p: string) => KEEP.some((k) => k.test(p));
test('my jobs and a crew\'s day stay on the phone', () => {
  for (const p of ['/me', '/jobs/1f', '/client/account', '/client/jobs/1f', '/crew/dashboard', '/crew/jobs-page', '/crew/job-page/1f', '/crew/calendar', '/fleet/jobs/1f', '/fleet/jobs?filter=open']) assert.ok(kept(p), p);
});
test('money, papers, private links, chat, investors and staff do not', () => {
  for (const p of ['/client/papers', '/client/pay/x', '/client/quote/x', '/client/sign/x', '/client/invoice/x', '/client/documents/1f', '/crew/earnings', '/crew/account', '/crew/file?key=x', '/crew/site/leads/1f', '/fleet/account', '/fleet/earnings',
    '/investor/home', '/staff/me', '/chat', '/live-map', '/public/referral/x']) assert.ok(!kept(p), p);
});
test('how to get in and private links are never kept', () => { for (const k of ['access_notes', 'tip_token', 'ics_token', 'ics_url']) assert.ok(STRIP.test(k), k); });
