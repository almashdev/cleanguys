import type { ClientRewards } from './rewards';
import type { OwedData } from '@/features/pay/owed';

// How a job's and a quote's status read to the client.
export const JOB_STATUS: Record<string, string> = {
  requested: 'Requested', quoted: 'Quoted', quote_accepted: 'Booked, crew to be set', scheduled: 'Scheduled', assigned: 'Crew assigned', en_route: 'On the way',
  in_progress: 'In progress', completed: 'Done', invoiced: 'Invoice sent', paid: 'Paid', cancelled: 'Cancelled'
};
export const JOB_STEPS = ['quote_accepted', 'scheduled', 'en_route', 'in_progress', 'completed', 'paid'] as const;
export const QUOTE_STATUS: Record<string, string> = { sent: 'Waiting for your yes', accepted: 'Booked', declined: 'Declined', expired: 'Ended', withdrawn: 'Withdrawn', pending: 'Being prepared' };
export const INVOICE_STATUS: Record<string, string> = { sent: 'To pay', pending: 'To pay', overdue: 'Past due', paid: 'Paid', void: 'Cancelled' };
export const card = 'block rounded-xl border bg-white p-4';

export interface Account {
  customer: { name: string | null; phone: string | null; address: string | null; city: string | null; texts_on?: boolean; birthday?: string | null } | null;
  rewards?: ClientRewards | null;
  owed?: OwedData[];
  quotes: Array<{ number: string; status: string; token: string; service: string; total_cents: number; expires_at: string | null; open: boolean; created_at: string }>;
  requests: Array<{ number: string; service: string; created_at: string }>;
  jobs: Array<{ id: string; job_number: string; status: string; service: string; date: string | null; preferred_date: string | null; total_cents: number }>;
  invoices: Array<{ id: string; number: string; status: string; token: string; amount_cents: number; left_cents?: number; due_date: string | null; paid_at: string | null; job_number: string | null }>;
  documents: Array<{ id: string; kind: string; subject: string; created_at: string }>;
  updates: Array<{ label: string; at: string; number: string | null }>;
  series?: Array<{ id: string; number: string; service: string; every_weeks: number; next_on: string; until_on: string | null; status: string; total_cents: number }>;
}
