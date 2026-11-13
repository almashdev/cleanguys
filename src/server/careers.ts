import 'server-only';
import { LastGood } from '@almash/kit/platform';

// Careers sync from the central Almash hub: this page shows only CleanGuys' open roles from the hub's public role
// feed, and every Apply button opens the central application with the role selected. No applicant data lives here.
// Pay is shown on the central page only.
export interface OpenRole { slug: string; title: string; summary: string; duties: string[]; requirements: string[]; workMode: string; employment: string | null; hours: string | null; postedAt: string }
const WORK_MODE: Record<string, string> = { remote: 'Remote', in_person: 'In person', hybrid: 'Hybrid', remote_or_in_person: 'Remote or in person' };
const text = (v: unknown, n: number): string => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => text(x, 300)).filter(Boolean).slice(0, 12) : []);

/** The feed's rows that belong to this business, cleaned. Anything malformed is dropped, never shown. */
export function ownRoles(feed: unknown, business = 'cleanguys'): OpenRole[] {
  const rows = (feed as { roles?: unknown })?.roles;
  if (!Array.isArray(rows)) return [];
  const out: OpenRole[] = [];
  for (const r of rows as Array<Record<string, unknown>>) {
    if (!r || typeof r !== 'object') continue;
    const mine = r.business === business || (Array.isArray(r.brands) && r.brands.includes(business));
    const slug = text(r.slug, 80), title = text(r.title, 120);
    if (!mine || !/^[a-z0-9][a-z0-9-]*$/.test(slug) || !title) continue;
    out.push({ slug, title, summary: text(r.summary, 600), duties: list(r.duties), requirements: list(r.requirements), workMode: WORK_MODE[text(r.work_mode, 30)] ?? '', employment: text(r.employment, 60) || null, hours: text(r.hours, 80) || null, postedAt: text(r.posted_at, 40) });
  }
  return out;
}
export const applyUrl = (base: string, slug: string): string => `${base.replace(/\/$/, '')}/${slug}/apply?from=cleanguys`;

const last = new LastGood<OpenRole[]>(24 * 3600_000);
let fresh: { at: number; roles: OpenRole[] } | null = null;
/** Open roles: read from the hub at most every 5 minutes; the last good list (up to a day old) when the hub is away. */
export async function openRoles(): Promise<{ roles: OpenRole[]; stale: boolean; reachable: boolean }> {
  if (fresh && Date.now() - fresh.at < 5 * 60_000) return { roles: fresh.roles, stale: false, reachable: true };
  const base = process.env.HUB_INTERNAL_URL;
  const got = await last.get('roles', async () => {
    if (!base) throw new Error('no hub');
    const r = await fetch(`${base.replace(/\/$/, '')}/api/careers/roles`, { signal: AbortSignal.timeout(3000), redirect: 'error', cache: 'no-store', headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`hub ${r.status}`);
    const j = (await r.json()) as { data?: unknown };
    return ownRoles(j.data ?? j);
  });
  if (!got) return { roles: [], stale: false, reachable: false };
  if (!got.stale) fresh = { at: Date.now(), roles: got.data };
  return { roles: got.data, stale: got.stale, reachable: true };
}
