// Leads hottest first, with the reason (platform REQ-046): who to call now, from what the lead itself says. The website and
// the phone app use this one rule. A lead that is won, lost or closed has no heat, so those lists stay newest first.
export interface Warm { created_at: string; status: string; form: string; phone: string | null; message: string | null; in_service_area: boolean | null; follow_up_at: string | null; last_contact_at: string | null }
export interface Heat { score: number; level: 'Hot' | 'Warm' | 'Can wait'; why: string[] }
const HOUR = 3_600_000, DAY = 24 * HOUR;
export const OPEN_LEAD = ['new', 'contacted', 'qualified', 'quoted'];
export function heatOf(l: Warm, now: number): Heat {
  if (!OPEN_LEAD.includes(l.status)) return { score: 0, level: 'Can wait', why: [] };
  const age = now - Date.parse(l.created_at), due = l.follow_up_at !== null && Date.parse(l.follow_up_at) <= now, why: Array<[number, string]> = [];
  if (due) why.push([40, 'contact is due']);
  if (!l.last_contact_at) why.push(age < HOUR ? [35, 'just came in'] : age < DAY ? [25, 'came in today, no answer yet'] : [15, 'nobody has answered yet']);
  if (l.form === 'quote') why.push([20, 'asked for a quote']);
  else if (l.message && l.form === 'contact') why.push([10, 'wrote to us']);
  if (l.phone) why.push([10, 'left a phone number']);
  let score = why.reduce((n, [p]) => n + p, 0);
  if (l.last_contact_at && now - Date.parse(l.last_contact_at) < DAY && !due) score -= 20;
  if (l.in_service_area === false) score -= 30;
  if (l.form === 'game') score -= 20;
  if (age > 14 * DAY) score -= 15;
  score = Math.max(0, score);
  return { score, level: score >= 50 ? 'Hot' : score >= 25 ? 'Warm' : 'Can wait', why: why.sort((a, b) => b[0] - a[0]).map(([, w]) => w) };
}
/** Each lead with its heat, the hottest first; leads of the same heat stay newest first, as the database gives them. */
export const hottest = <T extends Warm>(rows: T[], now: number): Array<T & { heat: Heat }> => rows.map((l) => ({ ...l, heat: heatOf(l, now) })).sort((a, b) => b.heat.score - a.heat.score);
/** "Hot: asked for a quote, left a phone number"; nothing for a closed lead. */
export const heatLine = (h: Heat): string | null => (h.why.length ? `${h.level}: ${h.why.join(', ')}` : null);
