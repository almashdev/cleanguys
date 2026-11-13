import 'server-only';
import { LastGood } from '@almash/kit/platform';

// Careers sync from the central Almash careers hub: this page shows only CleanGuys' open roles from the public role
// feed (GET /api/careers/roles?business=cleanguys), and every Apply button opens the central application. No
// applicant data lives here, and pay never appears in this site.
export interface OpenRole { id: string; title: string; type: string; location: string; summary: string; applyUrl: string }
export const CAREERS_HOME = 'https://almash.ca/careers';
const text = (v: unknown, n: number): string => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '');

/** The feed's rows that belong to this business, cleaned. A row with no title, or an Apply link that is not on
 *  almash.ca, is dropped, never shown. Fields outside the contract (pay, for one) are never read. */
export function ownRoles(feed: unknown, business = 'cleanguys'): OpenRole[] {
  const rows = (feed as { roles?: unknown })?.roles;
  if (!Array.isArray(rows)) return [];
  const out: OpenRole[] = [];
  for (const r of rows as Array<Record<string, unknown>>) {
    if (!r || typeof r !== 'object' || r.business !== business) continue;
    const title = text(r.title, 120), apply = text(r.apply_url, 300);
    let ok = false;
    try { const u = new URL(apply); ok = u.protocol === 'https:' && (u.hostname === 'almash.ca' || u.hostname.endsWith('.almash.ca')); } catch { ok = false; }
    if (!title || !ok) continue;
    out.push({ id: text(r.id, 80) || title, title, type: text(r.type, 60), location: text(r.location, 80), summary: text(r.summary, 600), applyUrl: apply });
  }
  return out;
}
export const feedUrl = (business = 'cleanguys'): string => `${(process.env.CAREERS_FEED_URL ?? 'https://almash.ca').replace(/\/$/, '')}/api/careers/roles?business=${business}`;

const last = new LastGood<OpenRole[]>(24 * 3600_000);
let fresh: { at: number; roles: OpenRole[] } | null = null;
/** Open roles: read from the central feed at most every 10 minutes; the last good list (up to a day old) when it is away. */
export async function openRoles(): Promise<{ roles: OpenRole[]; reachable: boolean }> {
  if (fresh && Date.now() - fresh.at < 10 * 60_000) return { roles: fresh.roles, reachable: true };
  const got = await last.get('roles', async () => {
    const r = await fetch(feedUrl(), { signal: AbortSignal.timeout(3000), redirect: 'error', cache: 'no-store', headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`feed ${r.status}`);
    return ownRoles(await r.json());
  });
  if (!got) return { roles: [], reachable: false };
  if (!got.stale) fresh = { at: Date.now(), roles: got.data };
  return { roles: got.data, reachable: true };
}
