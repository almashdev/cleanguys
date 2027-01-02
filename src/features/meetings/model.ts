// A booked call, as the database gives it (0257). Shared by the website and the phone app's api.
export interface CallDay { day: string; label: string; times: Array<{ at: string; label: string }> }
export interface Call { id: string; at: string; when: string; day: string; start: string; minutes: number; status: 'booked' | 'done' | 'missed' | 'cancelled'; topic: string | null; phone_end: string; with: string | null }
/** The private page /call/<token>. */
export interface CallPage { kind: 'lead' | 'crew'; first_name: string | null; open: boolean; minutes: number; phone_end: string | null; call: Call | null; days: CallDay[] }
/** What staff see. */
export interface StaffCall extends Call { kind: 'lead' | 'crew'; who: string | null; page: string; phone: string; staff: string | null; mine: boolean; past: boolean; days?: CallDay[] }
export interface CallsOf { open: boolean; url: string | null; call: StaffCall | null; past: StaffCall[] }
export interface CallsWeek { set: boolean; calls: StaffCall[] }
export interface CallPerson { id: string; name: string; role: string; takes: 'lead' | 'crew' | 'both'; hours: Record<string, [string, string]>; off: string[] }
export const WEEK_DAYS: ReadonlyArray<[string, string]> = [['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['0', 'Sunday']];
export const TAKES: Record<CallPerson['takes'], string> = { lead: 'Clients', crew: 'Companies that want to join', both: 'Clients and companies' };
/** Sales open leads and Dispatch open companies, so the others can not be chosen for them. */
export const takesFor = (role: string): Array<CallPerson['takes']> => (role === 'sales' ? ['lead'] : role === 'dispatch' ? ['crew'] : ['both', 'lead', 'crew']);
export const STATUS_OF: Record<Call['status'], string> = { booked: 'Booked', done: 'Talked', missed: 'No answer', cancelled: 'Cancelled' };
const CALL_SAID: Record<string, string> = { invite: 'Sent. They choose a time and you see it here.', cancel: 'Cancelled. They were told by email.', done: 'Saved.', missed: 'Saved. Try them again, or send the link for a new time.' };
/** The answer to a staff button on a call, and to saving hours: the same words on the website and in the app. */
export const callSaid = (what: string, r: unknown): string => CALL_SAID[what] ?? `The call is now ${(r as { when: string }).when} They were told by email.`;
export const hoursSaid = (r: unknown): string => ((r as { days: number }).days ? 'Saved. Their open times are offered from now on.' : 'Saved. No call can be booked with them.');
/** What the hours form sends: the seven days, the days off that stay, and a new one or a range of them. */
export function hoursInput(get: (k: string) => string, all: (k: string) => string[]) {
  const hours = Object.fromEntries(WEEK_DAYS.map(([d]) => [d, [get(`from_${d}`), get(`to_${d}`)]]).filter(([, h]) => h![0] || h![1]));
  const off = new Set(all('off')), from = get('off_from'), to = get('off_to') || from;
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) for (let d = new Date(`${from}T00:00:00Z`), n = 0; n < 60 && d.toISOString().slice(0, 10) <= to; n++, d = new Date(d.getTime() + 86_400_000)) off.add(d.toISOString().slice(0, 10));
  return { staff_id: get('staff_id'), takes: get('takes'), hours, off: [...off] };
}
