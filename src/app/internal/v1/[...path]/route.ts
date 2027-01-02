import { ApiFailure, APPROVAL_ACTIONS, bridgeFailure, callStepsRoute, createInternalHandler, parseApprovalAction, parseDoorCall, decodeCursor, healthPayload, LEAD_STATUSES_V1, MAX_NOTE_CHARS, notSupported, page, REQUIRED_ACTIONS, type Route, type RouteContext } from '@/server/internal-kit';
import { textStopsRoute } from '@almash/kit/comms';
import { HubKeys } from '@almash/kit/sso';
import { env } from '@/lib/env';
import { Refusal, server } from '@/lib/db';
import { liveMap } from '@/server/live-map';
import { ROLE_MAP } from '@/server/session';
import type { ServerName } from '@/lib/db/types';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

export const dynamic = 'force-dynamic';
// The internal API v1 the Almash hub calls on the private network (spec section 7). Every request is signed; the kit
// handler checks the signature, the actor token, the rate limit and wraps answers in the envelope. Each route reads
// one database function. The hub never reads tables.
const MONEY_ROLES = ['admin', 'finance'];
const LEAD_ROLES = ['admin', 'sales'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Row = Record<string, unknown>;
/** A keyset list: ask for limit + 1 rows, hand back limit and the cursor of the last one. */
function list(fn: ServerName, cursorOf: (r: Row) => unknown, extra: (c: RouteContext) => Row = () => ({})): Route['handle'] {
  return async (c) => {
    const rows = await server<Row[]>(fn, { ...extra(c), limit: c.limit, cursor: decodeCursor(c.cursor) });
    const pg = page(rows, c.limit, cursorOf);
    return { data: pg.rows, next_cursor: pg.next };
  };
}
const q = (c: RouteContext, k: string) => c.url.searchParams.get(k) ?? '';
const byCreated = (k = 'created_at') => (r: Row) => [r[k], r.id];

const routes: Record<string, Route> = {
  'GET /health': { handle: async () => ({ data: healthPayload({ slug: env.slug, version: env.version, schema: SCHEMA_MARKER, dbSchema: (await server<{ db_schema: string }>('health')).db_schema }) }) },
  'GET /meta': { handle: async () => ({ data: {
    biz: env.slug, name: 'CleanGuys',
    roles: [
      { role: 'admin', label: 'Admin', description: 'Everything, including settings and the audit log.', is_admin: true, functions: [] },
      { role: 'sales', label: 'Sales', description: 'Leads, quote requests, visitors and follow-ups.', is_admin: false, functions: ['sales'] },
      { role: 'dispatch', label: 'Dispatch', description: 'Jobs, crews and the schedule.', is_admin: false, functions: ['dispatch'] },
      { role: 'finance', label: 'Finance', description: 'Invoices, payments and money reports.', is_admin: false, functions: ['finance'] }
    ],
    order_kinds: ['job'], lead_statuses: LEAD_STATUSES_V1,
    order_statuses: ['requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress', 'completed', 'invoiced', 'paid', 'cancelled'],
    actions: [...REQUIRED_ACTIONS.filter((a) => a !== 'order.note'), ...APPROVAL_ACTIONS].map((action) => ({ action, target_kind: action.split('.')[0], roles: action.startsWith('lead') ? LEAD_ROLES : ['admin', 'sales', 'dispatch', 'finance'], money: false })),
    metrics: ['open_leads', 'unassigned_leads', 'quotes_open', 'jobs_today', 'open_todos', 'open_orders', 'unanswered', 'visitors_now']
  } }) },
  'GET /changes': { handle: async () => {
    const [changes, approvals] = await Promise.all([server<Row>('api_changes'), server<unknown[]>('hub_approvals')]);
    return { data: { ...changes, approvals } };
  } },
  // the hub's admin bridge (kit internal/bridge.ts): approvals, and this business's own door for the names it lists
  'GET /approvals': { actor: true, handle: async () => ({ data: await server<unknown[]>('hub_approvals') }) },
  'GET /door/catalog': { actor: true, handle: async () => ({ data: await server<unknown[]>('hub_catalog') }) },
  'POST /door': { actor: true, handle: async (c) => {
    const d = parseDoorCall(c.body);
    if (d.call.endsWith('_do') && !c.idempotencyKey) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    try { return { data: await server('hub_door', { staff_id: c.actor!.staff_id, call: d.call, name: d.name, params: d.params, request_id: c.requestId }) }; }
    catch (e) { if (e instanceof Refusal) throw bridgeFailure(e.code, e.message); throw e; }
  } },
  'GET /todos': { handle: list('api_todos', byCreated('opened_at'), (c) => ({ status: q(c, 'status'), assignee: q(c, 'assignee'), role: q(c, 'role') })) },
  'GET /alerts': { handle: list('api_alerts', byCreated('raised_at'), (c) => ({ open: q(c, 'open') })) },
  'GET /activity': { handle: list('api_activity', (r) => [r.id]) },
  // r44 port (0025): a Sales actor reads their own leads and the open pool, never another person's
  'GET /leads': { handle: list('api_leads', byCreated(), (c) => ({ status: q(c, 'status'), assignee: q(c, 'assignee'), ...(c.actor?.role === 'sales' ? { only_owner: c.actor.staff_id } : {}) })) },
  'GET /leads/:id': { actor: true, roles: LEAD_ROLES, handle: async (c) => {
    const lead = await server<Row | null>('api_lead', { id: c.params.id, ...(c.actor?.role === 'sales' ? { only_owner: c.actor.staff_id } : {}) });
    if (!lead) throw new ApiFailure(404, 'not_found', 'That lead was not found.');
    return { data: lead };
  } },
  // the Live map as the hub shows it: counts, towns and pages, no person's name
  'GET /live-map': { actor: true, roles: ['admin'], handle: async () => ({ data: await liveMap.read(null) }) },
  'GET /orders': { handle: list('api_orders', byCreated('placed_at'), (c) => ({ status: q(c, 'status'), customer_id: q(c, 'customer_id') })) },
  'GET /staff': { handle: list('api_staff', (r) => [r.staff_id]) },
  'GET /money/summary': { actor: true, roles: MONEY_ROLES, handle: async (c) => ({ data: await server('api_money_summary', { from: q(c, 'from'), to: q(c, 'to') }) }) },
  'GET /money/days': { handle: async (c) => ({ data: await server('api_money_days', { from: q(c, 'from'), to: q(c, 'to') }) }) },
  'GET /customers/changes': { handle: list('api_customers_changes', byCreated('updated_at')) },
  // the shared phone line asks every business "do you know this number?"; found in none is a plain null
  'GET /customers/lookup': { handle: async (c) => ({ data: await server<Row | null>('api_customer_lookup', { id: q(c, 'id') || null, email: q(c, 'email') || null, phone: q(c, 'phone') || null }) }) },
  // the whole list of numbers on STOP from the shared line: their marketing email stops too (0178, REQ-132)
  // the next steps a person agreed on the phone (REQ-162): the agent whose client, company or lead it is gets them
  'POST /calls/steps': callStepsRoute((steps) => server('agent_call_steps', { ...steps })),
  'POST /comms/stops': textStopsRoute((numbers) => server('text_stops_set', { p_numbers: numbers })),
  'POST /staff/sync': { handle: async (c) => {
    const b = (c.body ?? {}) as Row;
    if (!UUID.test(String(b.staff_id)) || (b.status !== 'active' && b.status !== 'ended')) throw new ApiFailure(400, 'bad_request', 'staff_id and status are required.');
    // the role as at sign-in; one this business does not have is no access, never a default
    const role = ROLE_MAP[String(b.role)] ?? null;
    try { return { data: await server('staff_sync', { staff_id: b.staff_id, email: b.email, name: b.name, role, status: role ? b.status : 'ended', mv: Number.isInteger(b.mv) ? b.mv : null }) }; }
    catch (e) { if (e instanceof Refusal) throw new ApiFailure(422, 'refused', e.message); throw e; }
  } },
  'POST /staff/revoke': { handle: async (c) => {
    const b = (c.body ?? {}) as Row;
    return { data: await server('staff_revoke', { sid: typeof b.sid === 'string' ? b.sid.slice(0, 80) : null, staff_id: typeof b.staff_id === 'string' && UUID.test(b.staff_id) ? b.staff_id : null,
      before: typeof b.before === 'string' && Number.isFinite(Date.parse(b.before)) ? b.before : null }) };
  } },
  'POST /actions': { actor: true, handle: async (c) => {
    if (!c.idempotencyKey) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    const b = (c.body ?? {}) as { action?: string; target?: { id?: string }; params?: Row };
    if (typeof b.params?.text === 'string' && b.params.text.length > MAX_NOTE_CHARS) throw new ApiFailure(422, 'refused', 'Keep the note under 2,000 characters.');
    if (b.action?.startsWith('lead.') && !LEAD_ROLES.includes(c.actor!.role)) throw new ApiFailure(403, 'forbidden', 'That role may not do this.');
    const ap = parseApprovalAction(c.body);
    if (ap) {
      try { return { data: await server('hub_approval_decide', { staff_id: c.actor!.staff_id, id: ap.id, approve: ap.approve, reason: ap.reason, request_id: c.requestId }) }; }
      catch (e) { if (e instanceof Refusal) throw bridgeFailure(e.code, e.message); throw e; }
    }
    try { return { data: await server('api_action', { idempotency_key: c.idempotencyKey.slice(0, 80), staff_id: c.actor!.staff_id, action: b.action, target: b.target ?? {}, params: b.params ?? {} }) }; }
    catch (e) {
      if (e instanceof Refusal) throw e.code === '42883' ? notSupported() : new ApiFailure(e.code === '42501' ? 403 : 422, e.code === '42501' ? 'forbidden' : 'refused', e.message);
      throw e;
    }
  } }
};

let handler: ((req: Request) => Promise<Response>) | null = null;
const handle = (req: Request) => (handler ??= createInternalHandler({ slug: env.slug, schemaMarker: SCHEMA_MARKER, keys: env.internalKeys(), hubKeys: new HubKeys(env.hubInternalUrl()), routes }))(req);
export const GET = handle;
export const POST = handle;
