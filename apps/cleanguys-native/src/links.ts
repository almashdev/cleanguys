// Site paths to screens (pure, no React Native). A pattern like '/account/jobs/:id' matches '/account/jobs/abc' and
// gives { id: 'abc' }; '/get/*' keeps the rest of the path in params.rest. The query string comes along as params too
// (?from=...&utm_source=... on the subcontractor application), and a path part wins over a query key of the same name.
const queryOf = (path: string): Record<string, string> => {
  const q = path.split('#')[0]!.split('?')[1]; const out: Record<string, string> = {};
  if (!q) return out;
  for (const [k, v] of new URLSearchParams(q)) if (!(k in out)) out[k] = v.slice(0, 300);
  return out;
};
/** The page a tapped phone alert opens: its `url` as a path of this site, or null when it is empty or points elsewhere. */
export function alertPath(data: unknown): string | null {
  const url = data && typeof data === 'object' ? (data as { url?: unknown }).url : null;
  if (typeof url !== 'string' || !url.trim()) return null;
  const p = url.trim().replace(/^https:\/\/(www\.)?cleanguys\.ca(?=[/?#]|$)/, '') || '/';
  return p.startsWith('/') && !p.startsWith('//') ? p : null;
}
export function matchLink(path: string, links: Record<string, string>): { screen: string; params: Record<string, string> } | null {
  const segs = path.split(/[?#]/)[0]!.split('/').filter(Boolean);
  for (const [pattern, screen] of Object.entries(links)) {
    const want = pattern.split('/').filter(Boolean);
    const params: Record<string, string> = {}; let ok = true;
    for (let i = 0; i < want.length; i++) {
      const w = want[i]!;
      if (w === '*') { params.rest = segs.slice(i).join('/'); ok = segs.length > i; break; }
      if (i >= segs.length) { ok = false; break; }
      if (w.startsWith(':')) params[w.slice(1)] = decodeURIComponent(segs[i]!); else if (w !== segs[i]) { ok = false; break; }
      if (i === want.length - 1 && segs.length > want.length) ok = false;
    }
    if (ok) return { screen, params: { ...queryOf(path), ...params } };
  }
  return null;
}
