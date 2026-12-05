'use server';
import { server, showable } from '@/lib/db';
import { rateKey } from '@/server/request';
import type { ClientState } from '@/server/actions/client';

// The review page's one write. The private link is the key; the database checks it again and keeps one rating a job.
export async function saveReview(_: ClientState, f: FormData): Promise<ClientState> {
  const token = String(f.get('token') ?? '').slice(0, 40);
  const stars = String(f.get('stars') ?? '').slice(0, 2);
  if (!/^[0-9a-f-]{36}$/.test(token)) return { ok: false, message: 'This link is not valid any more. Ask us for a new one.' };
  if (!/^[1-5]$/.test(stars)) return { ok: false, message: 'Choose from 1 to 5 stars.' };
  const key = await rateKey();
  if (key) {
    const r = await server<{ ok: boolean }>('rate_check', { key: `review:${key}`, limit: 20, window: '1 hour' }).catch(() => ({ ok: true }));
    if (!r.ok) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again, or call us.' };
  }
  try {
    await server('review_save', { token, stars, note: String(f.get('note') ?? '').slice(0, 1000) });
    return { ok: true, message: 'Thank you. Your review is saved.' };
  } catch (e) { return { ok: false, message: showable(e) }; }
}
