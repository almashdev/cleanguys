// Calendar invites for a job and for a booked call, from what the database says about the event (0256). The same event is the attachment of an
// email (REQUEST or CANCEL) and the download on the job page (PUBLISH): one UID, and the SEQUENCE the database raises with every change.
import { buildIcs, torontoTime, type IcsMethod } from '@almash/kit/calendar';

export interface CalendarRow { method: IcsMethod; uid: string; seq: number; day: string; start: string | null; end: string | null; title: string; about?: string | null; place?: string | null }
export interface IcsSender { name: string; email: string }

const at = (wall: string) => { const n = wall.split(/\D/).map(Number); return torontoTime(n[0]!, n[1]!, n[2]!, n[3] ?? 0, n[4] ?? 0); };
const compact = (day: string) => day.replace(/-/g, '');

/** The .ics text. No start: the whole day, which leaves the day open in a calendar and rings no alarm. */
export function eventIcs(c: CalendarRow, by: IcsSender, to?: string, cancelled = c.method === 'CANCEL'): string {
  const timed = Boolean(c.start && c.end);
  const text = buildIcs({
    method: c.method, uid: c.uid, sequence: c.seq, start: timed ? at(c.start!) : at(`${c.day}T00:00`), end: timed ? at(c.end!) : at(`${c.day}T23:00`),
    summary: `${by.name}: ${c.title}`, description: c.about ?? undefined, location: c.place ?? undefined, organizer: { name: by.name, email: by.email }, attendee: to ? { email: to } : undefined, prodId: `-//${by.name.replace(/[^\w .-]/g, '')}//Calendar//EN`
  }).replace(/RSVP=TRUE/, 'RSVP=FALSE');   // an answer would land in the inbox of the team: moving and cancelling is done on the page
  const own = cancelled && c.method === 'PUBLISH' ? text.replace('STATUS:CONFIRMED', 'STATUS:CANCELLED').replace(/BEGIN:VALARM[\s\S]*?END:VALARM\r\n/, '') : text;
  if (timed) return own;
  const next = new Date(`${c.day}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
  return own.replace(/DTSTART;TZID[^\r]*/, `DTSTART;VALUE=DATE:${compact(c.day)}`).replace(/DTEND;TZID[^\r]*/, `DTEND;VALUE=DATE:${compact(next.toISOString().slice(0, 10))}`)
    .replace('TRANSP:OPAQUE', 'TRANSP:TRANSPARENT').replace(/BEGIN:VALARM[\s\S]*?END:VALARM\r\n/, '');
}
