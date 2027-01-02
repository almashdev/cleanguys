import { viewNow } from '@/server/view-as';

const clock = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit' });
/** Whose account an Admin is looking at, until when, and the way out. Nothing for everybody else. */
export async function LookBanner() {
  const v = await viewNow();
  if (!v || v === 'ended') return null;
  return (
    <div role="status" data-testid="look-banner" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-amber-600 bg-amber-50 p-3 text-sm text-slate-900">
      <p className="min-w-0 break-words"><span className="font-bold">You are looking at {v.name}&apos;s account.</span> You see what they see. Nothing can be changed. It ends by itself at {clock.format(new Date(v.ends_at))}.</p>
      <a href="/staff/view-as" className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 font-semibold text-white">Stop looking</a>
    </div>);
}
