import 'server-only';
import { cache } from 'react';
import { blogTick, aiAsk, syncSeedTexts, type BlogStore, type Post, type PostStatus } from '@almash/kit/blog';
import { aiAvailable } from '@almash/kit/ai';
import { aiSpend } from '@/server/ai-spend';
import { server } from '@/lib/db';
import { NOTES } from '@/features/notes/config';
import { NOTE_SEEDS } from '@/features/notes/seeds';

// REQ-085: the quiet blog's reads and writes. The database functions are for the server only (migration 0073).
type Row = Record<string, unknown>;
const toPost = (r: Row): Post => ({
  slug: String(r.slug), title: String(r.title), description: String(r.description), bodyMd: String(r.body_md), topicId: String(r.topic_id), personaId: String(r.persona_id),
  tags: (r.tags as string[]) ?? [], status: r.status as PostStatus, links: (r.links as string[]) ?? [], publishedAt: r.published_at ? new Date(r.published_at as string).toISOString() : null,
  updatedAt: new Date(r.updated_at as string).toISOString(), source: r.source as Post['source']
});

export const notesStore: BlogStore = {
  async list(o) { return (await server<Row[]>('note_list')).map(toPost).filter((p) => !o?.status || p.status === o.status); },
  async get(slug) { const r = await server<Row | null>('note_get', { slug }); return r ? toPost(r) : null; },
  async save(p) {
    await server('note_save', { slug: p.slug, title: p.title, description: p.description, body_md: p.bodyMd, topic_id: p.topicId, persona_id: p.personaId, tags: [...p.tags], status: p.status,
      links: [...p.links], published_at: p.publishedAt, source: p.source });
  }
};

export const publishedNotes = cache(() => notesStore.list({ status: 'published' }).catch(() => [] as Post[]));
export const publishedNote = cache(async (slug: string) => { const p = /^[a-z0-9][a-z0-9-]{1,119}$/.test(slug) ? await notesStore.get(slug).catch(() => null) : null; return p?.status === 'published' ? p : null; });

let running = false, restUntil = 0;
/** The notes job: new seed posts at once, then one model-written post when the cadence allows. The model is slow, so the write runs in the
 *  background and never overlaps itself; the tick returns after the seeds.
 *  A subject the model cannot write is tried again a day later, not every hour, and the failure is logged. */
export async function runNotes(): Promise<{ seeded: number; writing: boolean }> {
  const seeded = await syncSeedTexts(notesStore, NOTE_SEEDS);
  if (!aiAvailable(process.env) || running || Date.now() < restUntil) return { seeded, writing: running };
  running = true;
  void blogTick({ cfg: NOTES, store: notesStore, seeds: {}, ask: aiAsk(process.env, { spend: aiSpend }) }).then(async ({ write: w }) => {
    const bad = w.done === 'failed' || w.done === 'error';
    if (bad) restUntil = Date.now() + 86_400_000;
    if (bad || w.done === 'published') await server('job_log', { runs: [{ name: 'notes_write', ok: !bad, ms: 0, error: bad ? w.message ?? 'the text did not pass its checks' : null }] });
  }).catch(() => undefined).finally(() => { running = false; });
  return { seeded, writing: true };
}
