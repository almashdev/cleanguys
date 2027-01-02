import { describe, expect, it } from 'vitest';
import { FakeSender, CONTENT_START } from '@almash/kit/email';
import { eventIcs, type CalendarRow } from './ics';
import { markInvite, withInvites } from '@/lib/invites';

const by = { name: 'CleanGuys', email: 'hello@example.test' };
const job: CalendarRow = { method: 'REQUEST', uid: 'job-1f0c', seq: 3, day: '2026-12-03', start: '2026-12-03T09:00', end: '2026-12-03T11:00', title: 'Gutter Cleaning (job CG-J-5001)', about: 'The crew arrives in this window.', place: '1 Test Road, Oakville' };
describe('calendar invites', () => {
  it('has the window in Toronto time, the place, one UID and the number of the change', () => {
    const t = eventIcs(job, by, 'dana@example.test').replace(/\r\n /g, '');
    for (const line of ['METHOD:REQUEST', 'UID:job-1f0c', 'SEQUENCE:3', 'DTSTART;TZID=America/Toronto:20261203T090000', 'DTEND;TZID=America/Toronto:20261203T110000', 'LOCATION:1 Test Road\\, Oakville', 'SUMMARY:CleanGuys: Gutter Cleaning (job CG-J-5001)', 'STATUS:CONFIRMED']) expect(t).toContain(line);
    expect(t).toContain('RSVP=FALSE:mailto:dana@example.test'); expect(t.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
  it('a cancellation is the same event, off', () => {
    const t = eventIcs({ ...job, method: 'CANCEL', seq: 4 }, by, 'dana@example.test');
    expect(t).toMatch(/METHOD:CANCEL[\s\S]*UID:job-1f0c\r[\s\S]*SEQUENCE:4[\s\S]*STATUS:CANCELLED/);
  });
  it('without a window it is the whole day, with no alarm and the day left open', () => {
    const t = eventIcs({ ...job, method: 'PUBLISH', start: null, end: null, day: '2026-12-31' }, by);
    expect(t).toContain('DTSTART;VALUE=DATE:20261231\r\n'); expect(t).toContain('DTEND;VALUE=DATE:20270101\r\n');
    expect(t).toContain('TRANSPARENT'); expect(t).not.toContain('VALARM'); expect(t).not.toContain('ATTENDEE');
  });
  it('the download of a cancelled job says so', () => { expect(eventIcs({ ...job, method: 'PUBLISH' }, by, undefined, true)).toContain('STATUS:CANCELLED'); });
});
describe('the invite reaches the email that leaves', () => {
  const html = (x: string) => `<body>${CONTENT_START}<h1>${x}</h1></body>`;
  const mail = (h: string) => ({ from: 'a@example.test', to: 'dana@example.test', subject: 'x', html: h, text: 'x' });
  const send = async (h: string, rows: Array<[string, CalendarRow]>) => { const f = new FakeSender(); await withInvites(f, new Map(rows.map(([id, calendar]) => [id, { calendar, by, to: 'dana@example.test' }]))).send(mail(h)); return f.sent[0]!; };
  it('as a file a calendar reads, and the marker is gone', async () => {
    const m = await send(markInvite(html('Booked'), 'o-1'), [['o-1', job]]);
    expect(m.html).not.toContain('ics:'); expect(m.attachments).toHaveLength(1);
    expect(m.attachments![0]!.content_type).toContain('method=REQUEST'); expect(Buffer.from(m.attachments![0]!.content, 'base64').toString()).toContain('UID:job-1f0c');
  });
  it('two emails joined about one event carry the last word only; about two events, both', async () => {
    const both = markInvite(html('Moved'), 'o-2') + markInvite(html('Booked'), 'o-1');
    expect((await send(both, [['o-1', job], ['o-2', { ...job, method: 'CANCEL', seq: 4 }]])).attachments!.map((a) => a.filename)).toEqual(['cancelled.ics']);
    expect((await send(both, [['o-1', job], ['o-2', { ...job, uid: 'call-2b' }]])).attachments).toHaveLength(2);
  });
  it('an email is never lost over its invite', async () => {
    const m = await send(markInvite(html('Booked'), 'o-1'), [['o-1', { ...job, end: '2026-12-03T08:00' }]]);
    expect(m.attachments).toBeUndefined(); expect(m.html).toContain('Booked');
  });
});
