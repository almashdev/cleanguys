'use server';
import { door } from '@/lib/db';
import { staff } from '@/server/session';

// The pop-up marks a release as seen the moment it opens. The database checks the name; a refusal changes nothing.
export async function markReleaseSeen(release: string): Promise<void> {
  const s = await staff();
  if (s) await door(s, 'staff_do', 'release_seen_mark', { release }).catch(() => undefined);
}
