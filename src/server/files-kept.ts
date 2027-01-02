import 'server-only';
import { documents } from '@/integrations/esign';
import { server } from '@/lib/db';

/** Private files past their keep time (0273). The database gives none while the Admin switch is off. The file first, then the note. */
export async function sweepKeptFiles(): Promise<{ removed: number }> {
  const gone: string[] = [];
  for (const k of await server<string[]>('files_to_delete')) { try { await documents().delete(k); gone.push(k); } catch { /* the next run tries again */ } }
  if (gone.length) await server('files_gone', { keys: gone });
  return { removed: gone.length };
}
export const GONE = 'This file was deleted after its keep time.';
/** True when a file that is not in the store went on time. */
export const wentOnTime = (key: string) => server<boolean>('file_is_gone', { key }).catch(() => false);
/** The answer for a file that is not there: a small picture that says so when it went on time (pages show files as pictures), else not found. */
export async function missingFile(key: string): Promise<Response> {
  if (!(await wentOnTime(key))) return new Response('Not found', { status: 404 });
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" role="img" aria-label="${GONE}"><rect width="100%" height="100%" fill="#f1f5f9"/><text x="50%" y="48%" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#334155">Deleted after</text><text x="50%" y="58%" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#334155">its keep time</text></svg>`,
    { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}
