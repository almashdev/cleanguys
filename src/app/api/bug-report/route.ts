import { readBugReport } from '@almash/kit/bug-report';
import { bugShot, storeBugReport } from '@/server/bug-report';
import { staff } from '@/server/session';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

// Report a bug (0059; kit bug-report, as the Almash site has it): POST the form a BugReportButton sends (checked and
// cleaned again here), the pictures kept in the private storage bucket (bug-reports/<id>/, key made here). GET
// ?id=<report>&n=<i>: one picture, for its reporter or an Admin (the database decides who may read the report). Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const words = (e: unknown, d: string) => (e instanceof Error ? e.message.replace(/^.*?ERROR:\s*/, '') : d);

export async function POST(req: Request) {
  const me = await staff();
  if (!me || me.suspended) return Response.json({ ok: false, message: 'Sign in again.' }, { status: 401, headers: H });
  const host = req.headers.get('host') ?? 'cleanguys.ca';
  const r = await readBugReport(await req.formData().catch(() => null), { origin: `https://${host}`, portals: ['staff'], schema: SCHEMA_MARKER, userAgent: req.headers.get('user-agent') });
  if (!r.ok) return Response.json({ ok: false, message: r.message }, { status: r.status, headers: H });
  try {
    const out = await storeBugReport(me.id, r);
    return Response.json({ ok: true, data: out }, { headers: H });
  } catch (e) {
    return Response.json({ ok: false, message: words(e, 'The report was not sent.') }, { status: 400, headers: H });
  }
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = q.get('id') ?? '', n = Number(q.get('n') ?? 0);
  if (!UUID.test(id) || !Number.isInteger(n) || n < 0 || n > 5) return new Response('Unknown picture.', { status: 400, headers: H });
  const me = await staff();
  if (!me || me.suspended) return new Response('Sign in again.', { status: 401, headers: H });
  const got = await bugShot(me.id, id, n);
  if (!got) return new Response('No such picture.', { status: 404, headers: H });
  return new Response(Buffer.from(got.body), { headers: { 'content-type': got.mime, ...H,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}
