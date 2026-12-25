'use server';
import { door } from '@/lib/db';
import { staff } from '@/server/session';

// The pop-up marks each note as seen when the person closes it, after reading to its end. The database checks the name; a refusal changes nothing.
export async function markReleaseSeen(release: string): Promise<void> {
  const s = await staff();
  if (s) await door(s, 'staff_do', 'release_seen_mark', { release }).catch(() => undefined);
}
/** Every note of the pop-up in one call: a page opened right after no longer loses the later ones. */
export async function markReleasesSeen(releases: string[]): Promise<void> { for (const r of releases.slice(0, 50)) await markReleaseSeen(r); }
