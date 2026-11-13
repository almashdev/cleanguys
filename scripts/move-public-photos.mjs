#!/usr/bin/env node
// Cutover B, once: the client home photos and crew logos the old site kept in PUBLIC buckets move to the private
// bucket, so they are only ever shown through a ten-minute signed link (src/server/legacy-portal.ts).
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/move-public-photos.mjs [--empty-public]
// For each row with an old public link and no private key: the file is fetched, its type read from its bytes
// (JPEG, PNG or WebP only, 10 MB at most), stored under a key the script makes, the row gets the key and loses the
// public link. With --empty-public the two public buckets are emptied after every row moved. Running it again skips
// rows already moved. It prints counts only (no names, emails or links).
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const PRIVATE = 'cleanguys-private';
const PUBLIC = ['cleanguys-job-photos', 'cleanguys-fleet-assets'];
const MAX = 10 * 1024 * 1024;

/** The image type from the first bytes, or null. */
export function sniff(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', type: 'image/png' };
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  return null;
}

async function move(db, url, prefix) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) return { ok: false, why: `fetch ${res.status}` };
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX) return { ok: false, why: 'size' };
  const t = sniff(bytes);
  if (!t) return { ok: false, why: 'not an image' };
  const key = `${prefix}/${randomUUID()}.${t.ext}`;
  const { error } = await db.storage.from(PRIVATE).upload(key, bytes, { contentType: t.type, upsert: false });
  return error ? { ok: false, why: 'upload' } : { ok: true, key };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) { console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set'); process.exit(2); }
  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const count = { photos: 0, logos: 0, failed: 0 };
  const { data: photos, error: e1 } = await db.from('cleanguys_job_photos').select('id, url, photo_type').is('storage_key', null).not('url', 'is', null);
  if (e1) { console.error('could not read photos'); process.exit(1); }
  for (const r of photos) {
    const m = await move(db, r.url, `job-photos/${r.photo_type === 'after' ? 'after' : 'before'}`);
    if (!m.ok) { count.failed++; console.error(`photo ${r.id}: ${m.why}`); continue; }
    const { error } = await db.from('cleanguys_job_photos').update({ storage_key: m.key, url: null }).eq('id', r.id);
    if (error) count.failed++; else count.photos++;
  }
  const { data: fleets, error: e2 } = await db.from('cleanguys_fleets').select('id, logo_url').is('logo_key', null).not('logo_url', 'is', null);
  if (e2) { console.error('could not read crew logos'); process.exit(1); }
  for (const r of fleets) {
    const m = await move(db, r.logo_url, 'crew-logos');
    if (!m.ok) { count.failed++; console.error(`logo ${r.id}: ${m.why}`); continue; }
    const { error } = await db.from('cleanguys_fleets').update({ logo_key: m.key, logo_url: null }).eq('id', r.id);
    if (error) count.failed++; else count.logos++;
  }
  console.log(`moved ${count.photos} photos and ${count.logos} logos to the private bucket; ${count.failed} failed`);
  if (process.argv.includes('--empty-public')) {
    if (count.failed) { console.error('not emptying the public buckets: some rows failed'); process.exit(1); }
    for (const b of PUBLIC) {
      const { error } = await db.storage.emptyBucket(b);
      if (error) { console.error(`could not empty ${b}`); process.exit(1); }
      await db.storage.updateBucket(b, { public: false });
    }
    console.log('public buckets emptied and closed');
  }
  process.exit(count.failed ? 1 : 0);
}
