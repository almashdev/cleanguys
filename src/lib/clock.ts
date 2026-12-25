import { dayClockTo, clockTo, torontoAt } from '@almash/kit/time';

// Dates and times written the same way by the server and by every browser (Toronto time, Intl's numbers, our words),
// so a page never fails to hydrate on a date (ported from CarmaCars Release 46).
export { dayClockTo, clockTo };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A time of day as people say it: "13:30:00" as "1:30 p.m.", empty while none is set. */
export function hhmm(t: string | null | undefined): string {
  const [h, m] = (t ?? '').split(':').map(Number);
  return h === undefined || m === undefined || Number.isNaN(h + m) ? '' : `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h % 24 < 12 ? 'a.m.' : 'p.m.'}`;
}
/** A window in words, "9:00 a.m. to 11:00 a.m."; empty while no time is set. */
export const slot = (start: string | null | undefined, end?: string | null): string => (start ? `${hhmm(start)}${end ? ` to ${hhmm(end)}` : ''}` : '');
/** "Nov 8, 2026" */
export function dateTo(t: string | number | Date): string { const p = torontoAt(t); return p ? `${MON[p.month - 1]} ${p.day}, ${p.year}` : ''; }
