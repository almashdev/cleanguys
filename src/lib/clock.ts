import { dayClockTo, clockTo, torontoAt } from '@almash/kit/time';

// Dates and times written the same way by the server and by every browser (Toronto time, Intl's numbers, our words),
// so a page never fails to hydrate on a date (ported from CarmaCars Release 46).
export { dayClockTo, clockTo };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Nov 8, 2026" */
export function dateTo(t: string | number | Date): string { const p = torontoAt(t); return p ? `${MON[p.month - 1]} ${p.day}, ${p.year}` : ''; }
