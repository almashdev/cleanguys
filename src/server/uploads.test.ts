import { beforeEach, describe, expect, it, vi } from 'vitest';

// Photos sent behind the person (REQ-112): one photo is stored once however often it arrives, and only its own account may use it.
const s = vi.hoisted(() => ({ receipts: new Map<string, { answer: Record<string, unknown> | null }>(), files: new Map<string, string>(), photos: [] as string[], session: 'a' as string | null }));
vi.mock('@/lib/db', async (orig) => {
  const { Refusal } = await orig<typeof import('@/lib/db')>();
  const jobs: Record<string, string> = { '00000000-0000-4000-8000-0000000000a1': 'a' };
  return { Refusal, server: async (name: string, p: Record<string, unknown>) => {
    const id = `${p.p_owner} ${p.p_place} ${p.p_key}`;
    if (name === 'upload_claim') { const r = s.receipts.get(id); if (r) return r.answer ? { state: 'done', answer: r.answer } : { state: 'busy' }; s.receipts.set(id, { answer: null }); return { state: 'new', try: 1 }; }
    if (name === 'upload_done') { s.receipts.get(id)!.answer = p.p_answer as Record<string, unknown>; return null; }
    if (name === 'upload_release') { s.receipts.delete(id); return null; }
    if (name === 'upload_company') { if (!p.session) throw new Refusal('Sign in again to continue.', '42501'); if (p.id && jobs[String(p.id)] !== p.session) throw new Refusal('That job was not found.', 'P0001'); return { company: p.session }; }
    if (name === 'upload_answers') return (p.keys as string[]).flatMap((k) => { const a = s.receipts.get(`${p.owner} ${p.place} ${k}`)?.answer; return a && a.about === p.about ? [a.key] : []; });
    if (name === 'sub_photo_add') { s.photos.push(String(p.key)); return { ok: true }; }
    if (name === 'upload_hold') return null;
    throw new Error(name);
  } };
});
vi.mock('@/integrations/esign', () => ({ documents: () => ({ put: async (k: string) => { s.files.set(k, k); }, delete: async (k: string) => { s.files.delete(k); } }) }));
vi.mock('./request', () => ({ rateHit: async () => true, rateKeyOf: async () => 'k' }));
vi.mock('@/server/sub', () => ({ subSession: async () => s.session }));
vi.mock('@/server/client', () => ({ clientEmail: async () => null }));
vi.mock('@/server/session', () => ({ staff: async () => null }));
vi.mock('@/server/legacy-portal', () => ({ crewOf: async () => null, crewCall: async () => null }));
import { POST } from '@/app/api/uploads/[place]/route';
import { ownerOf, uploadedKeys } from './uploads';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const JOB = '00000000-0000-4000-8000-0000000000a1', KEY = '00000000-0000-4000-8000-0000000000f1';
const send = (place: string, file: Buffer | string = PNG, key = KEY) => {
  const f = new FormData(); f.append('id', JOB); f.append('kind', 'before'); f.append('file', new File([new Uint8Array(Buffer.from(file))], 'p.png'));
  return POST(new Request(`http://x.test/api/uploads/${place}`, { method: 'POST', body: f, headers: { 'idempotency-key': key } }), { params: Promise.resolve({ place }) });
};
beforeEach(() => { s.receipts.clear(); s.files.clear(); s.photos.length = 0; s.session = 'a'; });

describe('photos sent behind the person', () => {
  it('stores a photo once when it arrives twice', async () => {
    expect((await send('crew-photo')).status).toBe(200);
    expect(await (await send('crew-photo')).json()).toEqual({ ok: true, upload: KEY });
    expect([s.files.size, s.photos.length]).toEqual([1, 1]);
  });
  it('stores nothing for another company, a signed-out person or a file that is no picture', async () => {
    s.session = 'b'; expect((await send('crew-photo')).status).toBe(422);
    s.session = null; expect((await send('crew-photo')).status).toBe(401);
    for (const p of ['fleet-photo', 'evidence', 'problem-photo']) expect((await send(p)).status).toBe(401);
    s.session = 'a'; expect((await send('crew-photo', '<svg onload=alert(1)>')).status).toBe(422);
    expect([s.files.size, s.photos.length]).toEqual([0, 0]);
  });
  it('lets only the account that sent a file use it, for what it was sent for', async () => {
    expect((await send('crew-document')).status).toBe(200);
    expect(await uploadedKeys(ownerOf.crew('a'), 'crew-document', 'a', [KEY], 1)).toHaveLength(1);
    await expect(uploadedKeys(ownerOf.crew('b'), 'crew-document', 'b', [KEY], 1)).rejects.toThrow('no longer here');
    await expect(uploadedKeys(ownerOf.crew('a'), 'crew-document', 'b', [KEY], 1)).rejects.toThrow('no longer here');
  });
});
