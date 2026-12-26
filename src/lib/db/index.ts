import 'server-only';
import postgres from 'postgres';
import { clearSharedReads, friendlyDbError, refusalMessage } from '@almash/kit/db';
import { env } from '../env';
import type { DoorCall, DoorNames, ServerName } from './types';

// The one module that talks to the database driver. The web app has exactly three entries into the database, all SQL
// functions for the service role: public.server (what the site does by itself), public.door (what a signed-in staff
// member does) and public.learn (guides and the academy). No table is read or written from here.
type G = { __cgSql?: postgres.Sql };
const g = globalThis as unknown as G;
function sql(): postgres.Sql {
  g.__cgSql ??= postgres(env.databaseUrl(), { max: 8, idle_timeout: 20, connect_timeout: 10, prepare: false, onnotice: () => {} });
  return g.__cgSql;
}

/** A refusal the database wrote for people: safe to show as written. */
export class Refusal extends Error {
  readonly code: string;
  constructor(message: string, code: string) { super(message); this.name = 'Refusal'; this.code = code; }
}
const SHOWN = new Set(['P0001', '42501', '42883', '54000']);
/** Our own functions write their refusals with RAISE, whatever code they give (22023, 23505, P0002): those words are for people. The same
 *  codes from Postgres itself (a duplicate key, a bad cast) name tables and values, and stay hidden. */
export const writtenForPeople = (e: { code?: string; routine?: string }): boolean => SHOWN.has(e.code ?? '') || e.routine === 'exec_stmt_raise';
function rethrow(e: unknown, context: Record<string, unknown>): never {
  const pe = e as { message?: string; code?: string; routine?: string };
  if (pe.code && writtenForPeople(pe)) throw new Refusal(refusalMessage(pe.message ?? ''), pe.code);
  const f = friendlyDbError(pe as { message?: unknown; code?: unknown }, context);
  if (f !== e && f instanceof Error) throw new Refusal(f.message, 'friendly');
  throw new Error(`database call failed (${pe.code ?? 'no code'})`);
}

/** Guides and the academy (kit learn): the third entry, public.learn, with an app.learn_* name and its arguments. The
 *  staff id in the arguments always comes from the signed-in session (src/features/learn). */
export async function learnEntry<T = unknown>(name: string, p: Record<string, unknown> = {}): Promise<T> {
  try {
    const rows = await sql().unsafe('select public.learn($1, $2::text::jsonb) as r', [name, JSON.stringify(p)]);
    return rows[0]?.r as T;
  } catch (e) { rethrow(e, { fn: name }); }
}

/** The investor portal (kit investor): app.investor, its own entry, with a name on its list and its arguments. The
 *  server passes the verified staff id or the hash of the investor's session cookie, never what a browser chose. */
export async function investorEntry<T = unknown>(name: string, p: Record<string, unknown> = {}): Promise<T> {
  try {
    const rows = await sql().unsafe('select app.investor($1, $2::text::jsonb) as r', [name, JSON.stringify(p)]);
    return rows[0]?.r as T;
  } catch (e) { rethrow(e, { fn: name }); }
}

/** What the site does without a signed-in person: public reads, form sends, the minute tick, the hub API. */
export async function server<T = Record<string, unknown>>(name: ServerName, p: Record<string, unknown> = {}): Promise<T> {
  try {
    const rows = await sql().unsafe('select public.server($1, $2::text::jsonb) as r', [name, JSON.stringify(p)]);
    return rows[0]?.r as T;
  } catch (e) { rethrow(e, { fn: name }); }
}

export interface DoorUser { id: string; aal: string }
export type { DoorCall };
/** What a signed-in staff member does. The database checks the person, the second factor and the role. */
export async function door<T = Record<string, unknown>, C extends DoorCall = DoorCall>(user: DoorUser, call: C, name: DoorNames[C], p: Record<string, unknown> = {}): Promise<T> {
  try {
    const rows = await sql().unsafe('select public.door($1::text::uuid, $2, $3, $4, $5::text::jsonb) as r', [user.id, user.aal, call, name, JSON.stringify(p)]);
    if (call.endsWith('_do')) clearSharedReads();   // what a save changed is read again by the next visitor
    return rows[0]?.r as T;
  } catch (e) { rethrow(e, { fn: name, call }); }
}

export const showable = (e: unknown): string => (e instanceof Refusal ? e.message : refusalMessage(''));
