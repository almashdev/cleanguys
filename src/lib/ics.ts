// A calendar invite (RFC 5545) for one job: local Toronto time, the window when it is set (a whole day when not),
// the street as the place. A cancelled job is sent as cancelled, so a calendar that has it removes it.
export interface IcsJob { job_number: string; service: string; date: string; start: string | null; end: string | null; address: string; cancelled: boolean; updated_at: string; brand: string }
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const day = (d: string) => d.replace(/-/g, '');
const at = (d: string, t: string) => `${day(d)}T${t.replace(/:/g, '').slice(0, 4)}00`;
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** Fold lines at 75 octets, as the format asks. */
const fold = (line: string) => line.length <= 74 ? line : line.match(/.{1,73}/g)!.join('\r\n ');

export function jobIcs(j: IcsJob, host: string): string {
  const next = new Date(`${j.date}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
  const when = j.start
    ? [`DTSTART;TZID=America/Toronto:${at(j.date, j.start)}`, `DTEND;TZID=America/Toronto:${at(j.date, j.end ?? addHours(j.start, 2))}`]
    : [`DTSTART;VALUE=DATE:${day(j.date)}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, '')}`];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${esc(j.brand)}//Job//EN`, 'CALSCALE:GREGORIAN', `METHOD:${j.cancelled ? 'CANCEL' : 'PUBLISH'}`, 'BEGIN:VEVENT',
    `UID:${j.job_number}@${host}`, `DTSTAMP:${stamp(j.updated_at)}`, `SEQUENCE:${Math.floor(new Date(j.updated_at).getTime() / 1000) % 2147483647}`, ...when,
    `SUMMARY:${esc(`${j.brand}: ${j.service} (job ${j.job_number})`)}`, ...(j.address ? [`LOCATION:${esc(j.address)}`] : []),
    `DESCRIPTION:${esc(j.start ? 'The crew arrives in this window.' : 'The arrival window is emailed before the day.')}`, `STATUS:${j.cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT', 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}
function addHours(t: string, h: number): string {
  const [hh, mm] = t.split(':').map(Number);
  return `${String(Math.min((hh ?? 0) + h, 23)).padStart(2, '0')}:${String(mm ?? 0).padStart(2, '0')}`;
}
