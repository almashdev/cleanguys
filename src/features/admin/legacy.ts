import 'server-only';
import { door, showable, type DoorUser } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { withSignedUrls } from '@/server/legacy-portal';

// The data of the older Admin pages (dashboard, jobs, customers, invoices, crews, services, money), all through the door
// (0121): the database checks the Admin, writes the audit log and applies the rules. The website pages and the native app
// (REQ-094) call these same functions, so the data and the rules are in one place.
const desk = <T>(me: DoorUser, view: string, p: Record<string, unknown> = {}) => door<T>(me, 'admin_read', 'desk', { ...p, view });

export interface LegacyJobRow { id: string; job_number: string | null; service_type: string; customer_email: string; customer_name: string | null; cleanguys_fleets: { name: string } | null; scheduled_date: string | null; status: string; quoted_amount_cad: number | null; final_amount_cad: number | null }
export interface Dashboard { active: number; pending: number; completedToday: number; revenue: number; attention: LegacyJobRow[]; upcoming: LegacyJobRow[] }
export const adminDashboard = (me: DoorUser) => desk<Dashboard>(me, 'dashboard');

export const adminJobs = (me: DoorUser, o: { status?: string; fleet?: string; q?: string }) => desk<LegacyJobRow[]>(me, 'jobs', o);

export interface DeskJob extends LegacyJobRow { fleet_id: string | null; service_address: { line1?: string; unit?: string; city?: string; postal?: string; postal_code?: string } | null; scheduled_time_start: string | null; scheduled_time_end: string | null; preferred_date: string | null; notes: string | null; internal_notes: string | null; cancel_reason: string | null }
export interface JobPage {
  job: DeskJob; fleets: Array<{ id: string; name: string }>; open_invoice: string | null;
  photos: Array<{ id: string; photo_type: string; uploaded_at: string; url: string | null; storage_key: string | null }>;
  messages: Array<{ id: string; sender_type: string; sender_email: string; message: string; created_at: string }>;
  timeEntries: Array<{ id: string; clock_in: string | null; clock_out: string | null; duration_mins: number | null }>;
  items: Array<{ id: string; description: string | null; quantity: number; unit_price_cad: number | null; total_cad: number | null }>;
}
/** One job with its crews to choose from, photos (signed for ten minutes), messages, time and lines; null when missing. */
export async function adminJob(me: DoorUser, id: string) {
  const d = await desk<JobPage | null>(me, 'job', { id });
  return d ? { ...d, photos: await withSignedUrls(d.photos) } : null;
}

export interface CustomerRow { id: string; name: string | null; email: string; phone: string | null; city: string | null; is_commercial: boolean; company_name: string | null; created_at: string; jobs: number }
export const adminCustomers = (me: DoorUser, o: { q?: string } = {}) => desk<CustomerRow[]>(me, 'customers', o);

export interface Receipt { amount_cad: number; paid_at: string | null; reference: string; how: string | null; client: string | null; job_id: string | null }
export interface Financials { totalRevenue: number; outstanding: number; platformFees: number; fleetPayouts: number; recent: Receipt[] }
export const adminFinancials = (me: DoorUser) => desk<Financials>(me, 'financials');

export interface FleetRow { id: string; name: string; owner_email: string; phone: string | null; plan: string; status: string; platform_fee_pct: number; rating: number | null; review_count: number | null; stripe_account_id: string | null; services: string[] | null; service_areas: string[] | null; years_experience: number | null; paused_reason: string | null; created_at: string }
export interface FleetApplication { id: string; business_name: string; contact_email: string; contact_phone: string | null; services_offered: string[] | null; service_areas: string[] | null; years_experience: number | null; created_at: string }
/** The crews, and the applications still waiting: the companies the apply form (app.sub_apply) added with status applied.
 *  An answer goes through the staff door (sub_decide), the same rule the staff portal uses. */
export async function adminFleets(me: DoorUser) {
  const fleets = await desk<FleetRow[]>(me, 'fleets');
  const applications: FleetApplication[] = fleets.filter((f) => f.status === 'applied' || f.status === 'pending').reverse()
    .map((f) => ({ id: f.id, business_name: f.name, contact_email: f.owner_email, contact_phone: f.phone, services_offered: f.services, service_areas: f.service_areas, years_experience: f.years_experience, created_at: f.created_at }));
  return { fleets, applications };
}

export interface InvoiceRow { id: string; number: string | null; title: string | null; bill_to: string | null; job_id: string | null; customer_email: string; amount_cad: number; status: string; due_date: string | null; past_due: boolean; paid_at: string | null; created_at: string; view_token: string; cleanguys_jobs: { job_number: string; service_type: string } | null }
export const adminInvoices = (me: DoorUser, o: { status?: string } = {}) => desk<InvoiceRow[]>(me, 'invoices', o);

/** The services the site sells (app.service): the "from" price and its unit show on the public pages. */
export interface ServiceRow { id: string; name: string; description: string | null; base_price_cad: number | null; unit: string | null; active: boolean }
export const adminServices = (me: DoorUser) => desk<ServiceRow[]>(me, 'services');

// ------------------------------------------------------------------ writes: null when saved, else why not, in plain words
type Why = string | null;
async function put(me: DoorUser, name: DoorNames['admin_do'], p: Record<string, unknown>): Promise<Why> {
  try { await door(me, 'admin_do', name, p); return null; } catch (e) { return showable(e); }
}
/** Crew, notes and the working status. The client's emails for a change are queued by the database (0029 job notices). */
export const adminJobSave = (me: DoorUser, id: string, p: { status: string; fleet_id: string; internal_notes: string }) => put(me, 'desk_job_save', { ...p, id });
export const adminJobMessage = (me: DoorUser, id: string, message: string) => put(me, 'desk_job_message', { id, message });
export const PAY_WORDS = 'Record the payment on the job in the staff portal (Jobs, Record the payment), so it is in the ledger and the client gets a receipt.';
/** An unpaid invoice can be cancelled (void); a payment is never a status flip. */
export async function adminInvoiceStatus(me: DoorUser, id: string, status: string): Promise<Why> {
  if (status === 'paid') return PAY_WORDS;
  if (status !== 'void') return 'An invoice can only be cancelled here. Make a new one on the job.';
  return put(me, 'desk_invoice_void', { id });
}
export const adminFleetFee = (me: DoorUser, id: string, fee_pct: string) => put(me, 'desk_fleet_fee', { id, fee_pct });
export const adminServiceSave = (me: DoorUser, slug: string, p: { price: number | null; unit: string; active: boolean }) =>
  put(me, 'service_save', { slug, from_price_cents: p.price ? String(Math.round(p.price * 100)) : '', price_unit: p.unit, active: p.active });
