// Calendar days as text (2026-12-04), with no time zone in the way: the date sheet's months (pure, so it is tested).
const at = (d: string) => new Date(`${d.length === 7 ? `${d}-01` : d}T12:00:00Z`);
/** "2026-12" moved by months. */
export const shiftMonth = (m: string, by: number) => { const x = at(m); x.setUTCMonth(x.getUTCMonth() + by); return x.toISOString().slice(0, 7); };
export const monthTitle = (m: string) => at(m).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const dayTitle = (d: string) => at(d).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
/** A month's weeks, Sunday first; null fills the days of the neighbouring months. */
export function monthWeeks(m: string): Array<Array<string | null>> {
  const first = at(m); const lead = first.getUTCDay(); const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: Array<string | null> = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}
/** Today in Toronto, where the work is. */
export const torontoToday = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' });
/** "13:15" as "1:15 p.m.". */
export const clock = (t: string) => { const [h = 0, m = 0] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`; };
/** Every quarter hour as [value, words], from 6 in the morning round to 5:45; a time already set that is off the quarter is kept. */
export function times(current = ''): Array<[string, string]> {
  const all = Array.from({ length: 96 }, (_, i) => { const n = (i + 24) % 96; return `${String(Math.floor(n / 4)).padStart(2, '0')}:${String((n % 4) * 15).padStart(2, '0')}`; });
  return [...(current && !all.includes(current) ? [current] : []), ...all].map((t) => [t, clock(t)]);
}
