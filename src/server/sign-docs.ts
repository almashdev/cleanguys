import 'server-only';
import { after } from 'next/server';
import { createSignDocs } from '@almash/kit/sign-docs/server';
import type { SignMail } from '@almash/kit/sign-docs';
import { crossSiteWriteRefused } from '@almash/kit/security';
import { documents } from '@/integrations/esign';
import { door, Refusal, server } from '@/lib/db';
import type { DoorNames, ServerName } from '@/lib/db/types';
import { env } from '@/lib/env';
import { clientIp } from './request';

/** An address that bounced gets nothing, and staff are told so at once: the answer is false. */
async function mail(m: SignMail & { url: string }): Promise<boolean> {
  try { return await server<boolean>('sign_tell', { code: m.code, to: m.to, vars: { ...m.vars, url: m.url } }); }
  catch (e) { console.error(`email ${m.code} was not queued: ${e instanceof Error ? e.name : 'error'}`); return false; }
}

// Documents to sign (kit sign-docs, REQ-112). The database decides who sees what; the kit moves the PDFs, makes the signed
// copy and answers the requests.
export const signDocs = createSignDocs<{ id: string; aal: string }>({
  door: (staff, kind, name, p) => door(staff, kind, name as DoorNames[typeof kind], p),
  rpc: async <T>(fn: string, args: Record<string, unknown>) => (fn === 'rate_check'
    ? (await server<{ ok: boolean }>('rate_check', { key: args.p_key, limit: args.p_max, window: args.p_window })).ok as T
    : server<T>(fn as ServerName, args)),
  store: () => documents(),
  mail,
  isRefusal: (e) => e instanceof Refusal,
  origin: () => env.siteOrigin,
  // the proxy refuses a write from another website first; this one stays for a route that is ever left out of it
  crossSite: (req) => { const u = new URL(req.url); return crossSiteWriteRefused(req.method, `${u.protocol}//${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? u.host}${u.pathname}`, req.headers.get('origin'), req.headers.get('sec-fetch-site')); },
  clientIp,
  salt: env.rateSalt,
  timeZone: 'America/Toronto',
  base: '/staff/documents',
  later: (work) => after(work)
});
