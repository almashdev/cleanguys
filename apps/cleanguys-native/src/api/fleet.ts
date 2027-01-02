// The fleet portal's API (server: src/features/mobile/slices/fleet.ts). Pure TypeScript on top of api.call.
import type { NoticePage, NoticeSave } from './notices';
import { query, seg } from '@almash/kit/native-app/api-core';
import type { Api, Answer } from '../api';
import { shortDay } from '../ui/month.ts';
import { hhmm } from './client.ts';

export interface FleetCopy {
  copy: { portal: string; signInBlurb: string; emailLabel: string; emailPlaceholder: string; earningsNote: string; payoutsTitle: string; payoutsNote: string; planNote: string; beforeFirst: string; afterFirst: string; noJobs: string; noJobsToday: string; noJobsUpcoming: string; noEarnings: string; noMessages: string; messagePlaceholder: string };
  services: string[]; areas: string[]; filters: string[]; flow: Record<string, { next: string; label: string }>;
}
export interface FleetJobRow { id: string; job_number: string; status: string; service: string; date: string | null; time: string | null; line1: string | null; city: string | null; payout_cents: number | null }
export interface FleetHome { fleet: { id: string; name: string; plan: string }; this_month_cents: number; last_month_cents: number; today: FleetJobRow[]; upcoming: FleetJobRow[] }
export interface FleetPhoto { id: string; photo_type: string; uploaded_at: string; url: string }
export interface FleetMessage { id: string; sender_type: string; message: string; created_at: string }
export interface FleetTime { id: string; clock_in: string | null; clock_out: string | null; duration_mins: number | null }
export interface FleetJob extends FleetJobRow {
  notes: string | null; access_notes?: string | null; address: { line1: string | null; unit: string | null; city: string | null; province: string | null; postal_code: string | null };
  next: { next: string; label: string } | null; blocked: string | null; photos: FleetPhoto[]; messages: FleetMessage[]; time_entries: FleetTime[];
}
export interface FleetEarnings { total_cents: number; this_month_cents: number; rows: Array<{ job_number: string; service: string; date: string | null; net_cents: number | null; status: string }> }
export interface FleetAccount { name: string; phone: string; email: string; plan: string; services: string[]; service_areas: string[]; logo_url: string | null }
export interface FleetAccountSave { name: string; phone: string; services: string[]; service_areas: string[]; logo_base64?: string }

/** The place line of a job: "1 Main St, Ajax". */
export const place = (j: { line1: string | null; city: string | null }) => [j.line1, j.city].filter(Boolean).join(', ');
/** "Thu, Dec 24, 9:00 a.m."; without a day, "No date yet". */
export const dayAt = (d: string | null, t: string | null): string => (d ? [shortDay(d), hhmm(t)].filter(Boolean).join(', ') : 'No date yet');
/** The Maps search for an address (opens the phone's maps app). */
export const mapsQuery = (a: { line1: string | null; city: string | null }) => `https://maps.google.com/?q=${encodeURIComponent(`${a.line1}, ${a.city}`)}`;
/** The pay shown on a job: the crew's own payout, or that it is not set yet. */
export const payLabel = (cents: number | null, money: (c: number) => string) => (cents ? money(cents) : 'Not set yet');

export function fleetApi(call: Api['call']) {
  const get = <T>(path: string): Promise<Answer<T>> => call<T>('fleet', 'GET', path);
  const post = <T>(path: string, body: unknown = {}, key?: string): Promise<Answer<T>> => call<T>('fleet', 'POST', path, body, key);
  return {
    copy: () => call<FleetCopy>('public', 'GET', '/fleet/copy'),
    begin: (email: string) => call<{ message: string }>('public', 'POST', '/fleet/auth/begin', { email }),
    finish: (code: string, device?: string) => call<{ token: string }>('public', 'POST', '/fleet/auth/finish', { code, device }),
    signOut: () => post<Record<string, never>>('/fleet/sign-out'),
    deleteAccount: (confirm: string) => post<Record<string, never>>('/fleet/delete', { confirm }),
    home: () => get<FleetHome>('/fleet/home'),
    jobs: (status = '') => get<{ jobs: FleetJobRow[] }>(`/fleet/jobs${query({ status })}`),
    job: (id: string) => get<FleetJob>(`/fleet/jobs/${seg(id)}`),
    advance: (id: string, status: string, gps: { lat: number; lng: number } | null, key?: string) => post<{ status: string }>(`/fleet/jobs/${seg(id)}/status`, { status, gps }, key),
    message: (id: string, message: string) => post<FleetMessage>(`/fleet/jobs/${seg(id)}/message`, { message }),
    earnings: () => get<FleetEarnings>('/fleet/earnings'),
    account: () => get<FleetAccount>('/fleet/account'),
    saveAccount: (a: FleetAccountSave) => post<Record<string, never>>('/fleet/account', a),
    notices: () => get<NoticePage>('/fleet/notices'),
    saveNotices: (choices: NoticeSave[]) => post<NoticePage>('/fleet/notices', { choices }),
    pushRegister: (token: string, platform: 'ios' | 'android', device: string) => post<Record<string, never>>('/fleet/push', { token, platform, device }),
    pushRemove: (token: string | null) => post<Record<string, never>>('/fleet/push/remove', { token }),
    pushTest: () => post<{ n: number }>('/fleet/push/test')
  };
}
export type FleetApi = ReturnType<typeof fleetApi>;
