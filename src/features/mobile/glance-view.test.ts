import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lookOf, textProblem } from '@almash/kit/glance';
import { services } from '@/lib/services';
import { GLANCE_MIN_APP, glanceView, LOOK, SERVICES, VOCAB, type GlanceFacts, type GlanceJob } from './glance-view';
import { readCard, readPhone } from './slices/glance';

// read as text: the phone app's own files are typed for React Native
const native = (f: string) => readFileSync(`apps/cleanguys-native/${f}`, 'utf8');
const colours = (mode: string) => Object.fromEntries([...new RegExp(`${mode}: \\{([^}]+)\\}`).exec(native('src/brand.ts'))![1]!.matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]])) as never;
const NOW = Date.parse('2026-06-10T13:00:00Z'); // 9:00 a.m. in Toronto
const ID = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
const job = (o: Partial<GlanceJob> = {}): GlanceJob => ({ id: ID, number: 'CG-J-1001', service: 'Window Cleaning', status: 'scheduled', at: '2026-06-10T13:30:00Z', timed: true, since: null, clocked: false, late: false, ...o });
const view = (f: GlanceFacts) => { const r = glanceView(f, NOW); expect(r.refused).toEqual([]); return r.view; };

describe('what a phone shows outside the app (REQ-120)', () => {
  it('client: the crew on the way counts down to the booked time, then the job runs', () => {
    const way = view({ kind: 'client', jobs: [job({ status: 'en_route', since: '2026-06-10T12:55:00Z' })], quotes: [] });
    expect(way.live).toMatchObject([{ kind: 'visit', id: ID, title: 'Your crew is on the way', step: 'Booked for 9:30 a.m.', endsAt: '2026-06-10T13:30:00Z', path: `/account/jobs/${ID}` }]);
    expect(way.board?.lead).toMatchObject({ value: 'On the way', label: 'Your crew' });
    const run = view({ kind: 'client', jobs: [job({ status: 'in_progress', since: '2026-06-10T12:40:00Z' })], quotes: [] });
    // the same visit keeps its identity, so the card changes in place and one that was swiped away stays away
    expect(run.live).toMatchObject([{ kind: 'visit', id: ID, title: 'Your crew is working', startsAt: '2026-06-10T12:40:00Z', endsAt: null }]);
  });
  it('client: the next visit and a quote; nothing booked is no board', () => {
    const v = view({ kind: 'client', jobs: [job({ at: '2026-06-12T16:00:00Z', timed: false })], quotes: [{ number: 'CG-Q-12', expires_at: '2026-06-20T00:00:00Z' }] });
    expect(v.board?.lead).toMatchObject({ value: 'Fri, Jun 12', label: 'Next visit' });
    expect(v.board?.rows.map((r) => [r.title, r.note])).toEqual([['Job CG-J-1001', 'Window Cleaning'], ['Quote CG-Q-12', 'Ready for your answer']]);
    expect(v.live).toEqual([]);
    expect(view({ kind: 'client', jobs: [], quotes: [] }).board).toBeNull();
  });
  it('crew: the job timer, the drive, an offer with its clock', () => {
    const v = view({ kind: 'crew', jobs: [job({ status: 'in_progress', since: '2026-06-10T12:40:00Z', clocked: true }), job({ id: 'b', number: 'CG-J-1002', at: '2026-06-10T18:00:00Z' })], week: 1, offers: [{ id: 'o1', job_id: 'c', expires_at: '2026-06-10T15:00:00Z', service: 'Snow Removal' }] });
    expect(v.live.map((l) => [l.kind, l.title, l.step])).toEqual([['job', 'Job CG-J-1001', 'Clocked in'], ['offer', 'Job offer', 'Answer by 11:00 a.m.']]);
    expect(v.live[0]!.startsAt).toBe('2026-06-10T12:40:00Z');
    expect(v.board?.rows.map((r) => r.title)).toEqual(['Job CG-J-1001', 'Job offer', 'Job CG-J-1002']);
    expect(view({ kind: 'crew', jobs: [job({ status: 'en_route' })], week: 1, offers: [] }).live[0]).toMatchObject({ title: 'On the way to the job', step: 'Booked for 9:30 a.m.' });
    expect(view({ kind: 'crew', jobs: [job()], week: 1, offers: [] }).board?.lead).toMatchObject({ value: '9:30 a.m.', label: 'Next job', until: '2026-06-10T13:30:00Z' });
  });
  it('staff: the day and what waits for this role, and no card', () => {
    const f = (role: string): GlanceFacts => ({ kind: 'staff', role, jobs: [job()], today: 6, running: 1, late: 0, sent: 5, requests: 3, no_crew: 2, payouts: 4 });
    expect(view(f('admin')).board?.rows.map((r) => [r.title, r.time])).toEqual([['New requests', '3'], ['Jobs with no crew', '2'], ['Payouts to approve', '4']]);
    expect(view(f('sales')).board?.rows.map((r) => r.title)).toEqual(['New requests', 'Job CG-J-1001']);
    expect(view(f('finance')).board?.rows.map((r) => r.title)).toEqual(['Payouts to approve', 'Job CG-J-1001']);
    expect(view(f('dispatch')).live).toEqual([]);
  });
  it('the mark in the corner: what is late, an offer, a quote to answer', () => {
    const offer = { id: 'o1', job_id: 'c', expires_at: '2026-06-10T15:00:00Z', service: 'Snow Removal' };
    expect(view({ kind: 'crew', jobs: [job({ late: true }), job({ id: 'b' })], week: 2, offers: [offer] }).board?.chip).toEqual({ text: '1 late', tone: 'bad' });
    expect(view({ kind: 'crew', jobs: [job()], week: 1, offers: [offer] }).board?.chip).toEqual({ text: '1 offer', tone: 'warn' });
    expect(view({ kind: 'crew', jobs: [], week: 0, offers: [offer] }).board?.chip).toBeUndefined();
    expect(view({ kind: 'client', jobs: [job()], quotes: [{ number: 'CG-Q-12', expires_at: '2026-06-20T00:00:00Z' }] }).board?.chip).toEqual({ text: '1 to answer', tone: 'warn' });
    const staff = (role: string) => view({ kind: 'staff', role, jobs: [], today: 6, running: 1, late: 2, sent: 0, requests: 0, no_crew: 0, payouts: 0 }).board?.chip;
    expect([staff('admin'), staff('dispatch'), staff('sales'), staff('finance')]).toEqual([{ text: '2 late', tone: 'bad' }, { text: '2 late', tone: 'bad' }, undefined, undefined]);
  });
  it('what a person can pick for the widget is the work of their own role', () => {
    const names = (f: GlanceFacts) => view(f).more?.map((m) => `${m.name} ${m.board.lead.value}`);
    const staff = (role: string) => names({ kind: 'staff', role, jobs: [job()], today: 6, running: 1, late: 0, sent: 5, requests: 3, no_crew: 2, payouts: 4 });
    expect(staff('admin')).toEqual(['Jobs today 6', 'Waiting quotes 3', 'Jobs with no crew 2', 'Payouts to approve 4']);
    expect(staff('sales')).toEqual(['Jobs today 6', 'Waiting quotes 3']);
    expect(staff('dispatch')).toEqual(['Jobs today 6', 'Jobs with no crew 2']);
    expect(staff('finance')).toEqual(['Jobs today 6', 'Payouts to approve 4']);
    expect(names({ kind: 'crew', jobs: [job()], week: 3, offers: [] })).toEqual(['Next job 9:30 a.m.', 'This week 3', 'Offers waiting 0']);
    expect(view({ kind: 'none' }).more).toEqual([]);
  });
  it('a service it does not know, a partner number and odd data never put free words on a Lock Screen', () => {
    const v = view({ kind: 'client', jobs: [job({ service: 'Maria Example', number: 'J-77' })], quotes: [] });
    expect(JSON.stringify(v)).not.toContain('Maria');
    const r = glanceView({ kind: 'client', jobs: [job({ number: '12 Example Street' })], quotes: [] }, NOW);
    expect(JSON.stringify(r.view)).not.toContain('Example Street'); expect(r.refused.length).toBeGreaterThan(0);
  });
  it('every phrase fits, the services and colours are the site and app ones, the version is the app\'s', () => {
    for (const p of Object.values(VOCAB.phrases)) expect(textProblem(p.replace('{ref}', 'CG-J-1001').replace('{n}', '3').replace('{time}', '9:30 a.m.'), VOCAB)).toBeNull();
    expect(services.map((s) => s.slug.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' '))).toEqual([...SERVICES]);
    expect(LOOK).toEqual(lookOf({ name: 'CleanGuys', light: colours('light'), dark: colours('dark') }, 'cleanguys', 'sparkles'));
    expect(JSON.parse(native('app.json')).expo.version).toBe(GLANCE_MIN_APP);
  });
  it('shows nothing to someone whose access ended', () => {
    expect(view({ kind: 'none' })).toMatchObject({ board: null, live: [] });
  });
  it('reads only what a phone may say', () => {
    expect(readPhone({ token: 'a'.repeat(40), platform: 'ios', app: '1.1.0', start: 'ab'.repeat(20), draws: false })).toEqual({ token: 'a'.repeat(40), platform: 'ios', app: '1.1.0', start: 'ab'.repeat(20), draws: false });
    expect(readPhone({ token: 'short', app: 'x', start: 'zz', who: 'staff:1' })).toEqual({ token: null, platform: 'ios', app: null, start: null, draws: true });
    expect(readCard({ token: 'a'.repeat(40), over: 'swiped' })).toEqual({ token: 'a'.repeat(40), over: 'swiped' });
    expect(readCard({ token: 'a'.repeat(40), key: `visit:${ID}`, activity: 'x', live: null })).toEqual({ token: 'a'.repeat(40), key: `visit:${ID}`, activity: 'x', live: null });
    expect(readCard({ token: 'a'.repeat(40), key: 'no', activity: 'x' })).toBeNull();
  });
});
