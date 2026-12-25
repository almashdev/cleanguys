import { pickRelease } from '@almash/kit/whatsnew';
import { WhatsNew as Popup } from '@almash/kit/whatsnew/widget';
import '@almash/kit/whatsnew/whatsnew.css';
import { door } from '@/lib/db';
import { markReleaseSeen, markReleasesSeen } from '@/server/actions/whats-new';
import { STAFF_NOTES } from './notes';
import type { Staff } from '@/server/session';

// The "What's new" link in the staff menu; the pop-up opens by itself once after a release this person has not seen.
export async function WhatsNew({ me }: { me: Staff }) {
  const r = await door<{ seen: string[] }>(me, 'staff_read', 'release_seen').catch(() => null);
  const pick = r ? pickRelease(STAFF_NOTES, r.seen) : null;
  if (!pick) return null;
  return <Popup {...pick.latest} autoOpen={pick.autoOpen} onSeen={markReleaseSeen} onSeenAll={markReleasesSeen} className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 transition-colors duration-200 hover:bg-slate-100" />;
}
