import { door, Refusal, server } from '@/lib/db';
import { clientEmail } from '@/server/client';
import { crewCall, crewOf } from '@/server/legacy-portal';
import { staff } from '@/server/session';
import { subSession } from '@/server/sub';
import { ownerOf, receive, uploadCompany, type Received } from '@/server/uploads';

// One photo or file from a signed-in portal, sent behind the person by the page's upload queue (src/features/uploads/boxes.ts).
// Each place asks who this is and whether the job is theirs before anything is stored.
export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_BODY = 16 * 1024 * 1024;
const answer = (r: Received | { ok: false; status: number; message: string }) => Response.json(r.ok ? { ok: true, upload: r.upload } : { ok: false, message: r.message }, { status: r.ok ? 200 : r.status, headers: { 'cache-control': 'no-store' } });
const no = (status: number, message: string) => answer({ ok: false, status, message });
const signIn = () => no(401, 'Sign in again, then press Retry.');

export async function POST(req: Request, ctx: { params: Promise<{ place: string }> }) {
  const { place } = await ctx.params;
  if (Number(req.headers.get('content-length') ?? '0') > MAX_BODY) return no(413, 'That file is too big.');
  try {
    switch (place) {
      case 'crew-photo': case 'crew-document': {
        const session = await subSession(); if (!session) return signIn();
        const f = await form(req); if (!f) return unread();
        if (place === 'crew-document') {
          const company = await uploadCompany({ session });
          return answer(await receive({ headers: req.headers, owner: ownerOf.crew(company), place, file: f.file, rule: 'document', prefix: `sub-docs/${company}`, about: company, perHour: 30 }));
        }
        const company = await uploadCompany({ session }, f.id);
        return answer(await receive({ headers: req.headers, owner: ownerOf.crew(company), place, file: f.file, rule: 'photo', prefix: `job-photos/${f.id}`, about: f.id, perHour: 200,
          record: (key) => server('sub_photo_add', { session, id: f.id, kind: f.kind, key }) }));
      }
      case 'fleet-photo': {
        const crew = await crewOf(); if (!crew) return signIn();
        const f = await form(req); if (!f) return unread();
        if (f.kind !== 'before' && f.kind !== 'after') return no(422, 'Add a photo and say if it is before or after.');
        const company = await uploadCompany({ crew_email: crew.email }, f.id);
        return answer(await receive({ headers: req.headers, owner: ownerOf.crew(company), place, file: f.file, rule: 'photo', prefix: `job-photos/${f.kind}`, about: f.id, perHour: 200,
          record: (key) => crewCall('photo', { id: f.id, kind: f.kind, key }) }));
      }
      case 'evidence': {
        const me = await staff(); if (!me) return signIn();
        const f = await form(req); if (!f) return unread();
        if ((f.kind !== 'claim_id' && f.kind !== 'charge_id') || !UUID.test(f.id)) return no(422, 'That fee was not found.');
        // the door checks the role and the fee or claim and names its job (0079)
        const chk = await door<{ job_id?: unknown } | null>(me, 'staff_do', 'fee_evidence_attach', { [f.kind]: f.id, check_only: 'true' });
        if (typeof chk?.job_id !== 'string' || !UUID.test(chk.job_id)) return no(422, 'That job was not found.');
        return answer(await receive({ headers: req.headers, owner: ownerOf.staff(me.id), place, file: f.file, rule: 'photo', prefix: `evidence/${chk.job_id}`, about: f.id, perHour: 200 }));
      }
      case 'problem-photo': {
        const email = await clientEmail(); if (!email) return signIn();
        const f = await form(req); if (!f) return unread();
        const job = UUID.test(f.id) ? await server<{ report_until: string | null } | null>('client_job_more', { email, job_id: f.id }) : null;
        if (!job?.report_until) return no(422, 'A problem with this job cannot be reported here any more. Call us.');
        return answer(await receive({ headers: req.headers, owner: ownerOf.client(email), place, file: f.file, rule: 'photo', prefix: `evidence/${f.id}`, about: f.id, perHour: 60 }));
      }
    }
    return no(404, 'Not found.');
  } catch (e) {
    if (e instanceof Refusal) return e.code === '42501' && /sign in/i.test(e.message) ? signIn() : no(422, e.message);
    return no(503, 'The file could not be saved. It is tried again by itself.');
  }
}
const unread = () => no(400, 'The file could not be read. Try again.');
async function form(req: Request): Promise<{ id: string; kind: string; file: unknown } | null> {
  const f = await req.formData().catch(() => null);
  return f && { id: String(f.get('id') ?? '').slice(0, 40), kind: String(f.get('kind') ?? '').slice(0, 20), file: f.get('file') };
}
