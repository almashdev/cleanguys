import 'server-only';
import { createServiceClient } from '@/lib/supabase/server';
import { withSignedUrls } from '@/server/legacy-portal';

// The older Admin pages (dashboard, jobs, customers, invoices, crews, services, money) read and write the legacy
// cleanguys_* tables with the service client. The website pages, the /api/admin routes and the native app (REQ-094) call
// these same functions, so the data and the rules are in one place. The caller checks the Admin first.

export interface LegacyJobRow { id: string; job_number: string | null; service_type: string; customer_email: string; cleanguys_fleets: { name: string } | null; scheduled_date: string | null; status: string; quoted_amount_cad: number | null; final_amount_cad: number | null }

export async function adminDashboard() {
  const supabase = createServiceClient();
  const today = new Date().toISOString().split('T')[0];
  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [{ count: active }, { count: pending }, { count: completedToday }, { data: revenueData }, { data: attention }, { data: upcoming }] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*', { count: 'exact', head: true }).in('status', ['scheduled', 'assigned', 'en_route', 'in_progress']),
    supabase.from('cleanguys_jobs').select('*', { count: 'exact', head: true }).eq('status', 'requested'),
    supabase.from('cleanguys_jobs').select('*', { count: 'exact', head: true }).eq('status', 'completed').eq('scheduled_date', today),
    supabase.from('cleanguys_invoices').select('amount_cad').eq('status', 'paid').gte('paid_at', firstOfMonth),
    supabase.from('cleanguys_jobs').select('*, cleanguys_fleets(name)').in('status', ['requested', 'quoted']).order('created_at', { ascending: true }).limit(10),
    supabase.from('cleanguys_jobs').select('*, cleanguys_fleets(name)').gte('scheduled_date', today).in('status', ['scheduled', 'assigned']).order('scheduled_date', { ascending: true }).limit(10)
  ]);
  const revenue = (revenueData ?? []).reduce((sum: number, inv: { amount_cad: number }) => sum + (inv.amount_cad ?? 0), 0);
  return { active: active ?? 0, pending: pending ?? 0, completedToday: completedToday ?? 0, revenue, attention: (attention ?? []) as LegacyJobRow[], upcoming: (upcoming ?? []) as LegacyJobRow[] };
}

export async function adminJobs(o: { status?: string; fleet?: string }): Promise<LegacyJobRow[]> {
  let query = createServiceClient().from('cleanguys_jobs').select('*, cleanguys_fleets(name)').order('created_at', { ascending: false }).limit(100);
  if (o.status) query = query.eq('status', o.status);
  if (o.fleet) query = query.eq('fleet_id', o.fleet);
  const { data } = await query;
  return (data ?? []) as LegacyJobRow[];
}

/** One job with its crews to choose from, photos (signed for ten minutes), messages, time and lines; null when missing. */
export async function adminJob(id: string) {
  const supabase = createServiceClient();
  const [{ data: job }, { data: fleets }, { data: photos }, { data: messages }, { data: timeEntries }, { data: items }] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*, cleanguys_fleets(name, owner_email)').eq('id', id).single(),
    supabase.from('cleanguys_fleets').select('id, name').eq('status', 'active'),
    supabase.from('cleanguys_job_photos').select('*').eq('job_id', id).order('uploaded_at'),
    supabase.from('cleanguys_messages').select('*').eq('job_id', id).order('created_at'),
    supabase.from('cleanguys_time_entries').select('*').eq('job_id', id).order('clock_in'),
    supabase.from('cleanguys_job_items').select('*').eq('job_id', id)
  ]);
  if (!job) return null;
  return { job: job as Record<string, unknown>, fleets: fleets ?? [], photos: await withSignedUrls(photos), messages: messages ?? [], timeEntries: timeEntries ?? [], items: items ?? [] };
}

export async function adminCustomers() {
  const { data } = await createServiceClient().from('cleanguys_customers').select('*').order('created_at', { ascending: false });
  return data ?? [];
}

export async function adminFinancials() {
  const supabase = createServiceClient();
  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [{ data: paidInvoices }, { data: pendingInvoices }, { data: jobsThisMonth }] = await Promise.all([
    supabase.from('cleanguys_invoices').select('amount_cad, paid_at').eq('status', 'paid'),
    supabase.from('cleanguys_invoices').select('amount_cad').in('status', ['pending', 'sent', 'overdue']),
    supabase.from('cleanguys_jobs').select('final_amount_cad, platform_fee_pct, fleet_payout_cad, service_type').eq('status', 'paid').gte('updated_at', firstOfMonth)
  ]);
  const totalRevenue = (paidInvoices ?? []).reduce((s: number, i: { amount_cad: number }) => s + (i.amount_cad ?? 0), 0);
  const outstanding = (pendingInvoices ?? []).reduce((s: number, i: { amount_cad: number }) => s + (i.amount_cad ?? 0), 0);
  const platformFees = (jobsThisMonth ?? []).reduce((s: number, j: { final_amount_cad: number; platform_fee_pct: number }) => s + ((j.final_amount_cad ?? 0) * (j.platform_fee_pct ?? 7) / 100), 0);
  const fleetPayouts = (jobsThisMonth ?? []).reduce((s: number, j: { fleet_payout_cad: number }) => s + (j.fleet_payout_cad ?? 0), 0);
  /** The last 20 payments, newest first. */
  const recent = (paidInvoices ?? []).slice(-20).reverse() as Array<{ amount_cad: number; paid_at: string | null }>;
  return { totalRevenue, outstanding, platformFees, fleetPayouts, recent };
}

export interface FleetApplication { id: string; business_name: string; contact_email: string; contact_phone: string | null; services_offered: string[] | null; service_areas: string[] | null; years_experience: number | null; created_at: string }

/** The crews, and the applications still waiting: the companies the apply form (app.sub_apply) added with status applied.
 *  An answer goes through the staff door (sub_decide), the same rule the staff portal uses. */
export async function adminFleets() {
  const supabase = createServiceClient();
  const { data } = await supabase.from('cleanguys_fleets').select('*').order('created_at', { ascending: false });
  const fleets = data ?? [];
  const applications: FleetApplication[] = fleets.filter((f) => f.status === 'applied' || f.status === 'pending').reverse()
    .map((f) => ({ id: f.id, business_name: f.name, contact_email: f.owner_email, contact_phone: f.phone, services_offered: f.services, service_areas: f.service_areas, years_experience: f.years_experience, created_at: f.created_at }));
  return { fleets, applications };
}

export async function adminInvoices() {
  const { data } = await createServiceClient().from('cleanguys_invoices').select('*, cleanguys_jobs(job_number, service_type)').order('created_at', { ascending: false });
  return data ?? [];
}

export async function adminServices() {
  const { data } = await createServiceClient().from('cleanguys_services').select('*').order('name');
  return data ?? [];
}

// ------------------------------------------------------------------ writes: each answers the row, or the error's words
type W = { data: Record<string, unknown> | null; error: string | null };
const out = (r: { data: unknown; error: { message: string } | null }): W => ({ data: (r.data as Record<string, unknown>) ?? null, error: r.error ? r.error.message : null });

export async function adminJobPatch(id: string, body: Record<string, unknown>): Promise<W> {
  // the client's emails for a status, crew or date change are queued by the database (0029 job notices)
  return out(await createServiceClient().from('cleanguys_jobs').update({ ...body, updated_at: new Date().toISOString() }).eq('id', id).select().single());
}
export async function adminJobMessage(jobId: string, message: string): Promise<W> {
  return out(await createServiceClient().from('cleanguys_messages').insert({ job_id: jobId, sender_type: 'admin', sender_email: 'staff', message }).select().single());
}
/** An invoice is cancelled (void) or sent again; a payment is never a status flip. */
export async function adminInvoiceStatus(id: string, status: string): Promise<W & { status: number }> {
  if (status === 'paid') return { data: null, error: 'Record the payment on the job in the staff portal (Jobs, Record the payment), so it is in the ledger and the client gets a receipt.', status: 400 };
  if (status !== 'void' && status !== 'sent') return { data: null, error: 'An invoice can be cancelled (void) or sent again.', status: 400 };
  const r = out(await createServiceClient().from('cleanguys_invoices').update({ status }).eq('id', id).select().single());
  return { ...r, status: r.error ? 500 : 200 };
}
export async function adminFleetPatch(id: string, body: Record<string, unknown>): Promise<W> {
  return out(await createServiceClient().from('cleanguys_fleets').update(body).eq('id', id).select().single());
}
export async function adminServiceCreate(body: Record<string, unknown>): Promise<W> {
  return out(await createServiceClient().from('cleanguys_services').insert(body).select().single());
}
export async function adminServicePatch(id: string, body: Record<string, unknown>): Promise<W> {
  return out(await createServiceClient().from('cleanguys_services').update(body).eq('id', id).select().single());
}
