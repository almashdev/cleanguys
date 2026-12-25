'use client';
import { useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useUploads } from '@almash/kit/uploads';
import { MultiPhoto } from '@almash/kit/uploads/picker';
import { Said } from '@almash/kit/ui/said';
import { ActionForm } from '@/features/staff/ActionForm';
import { ClockForm } from '@/features/subs/ClockForm';
import { crewStep } from '@/server/actions/crew';
import { setJobStatus } from '@/server/actions/sub';
import { box, photosOf, places, SAVES, unsentOf, type Side } from './boxes';

const quiet = 'inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-semibold text-foreground disabled:opacity-60';
type Kind = 'before' | 'after';
type Said1 = { ok: boolean; message: string };
/** Many before or after photos of one job. The job has each one as soon as it arrives; the crew carries on meanwhile. */
export function JobPhotos({ side, jobId, kind, already }: { side: 'crew' | 'fleet'; jobId: string; kind: Kind; already: number }) {
  return <MultiPhoto box={box(side)} group={`job:${jobId}:${kind}`} sender="photo" args={{ place: `${side}-photo`, id: jobId, kind }} alone already={already} max={40}
    label={`${kind === 'before' ? 'Before' : 'After'} photos`} hint="Pick as many as you like. They send while you work." chooseLabel={`Add ${kind} photos`} buttonClass={quiet} testId={`${kind}-photos`} />;
}

const LATER = 'Saves by itself when your photos arrive. You can carry on.';
/** The last step of a job: with photos still on their way it waits for them, and the crew does not. */
export function CrewStep({ jobId, number, to, label }: { jobId: string; number: string; to: string; label: string }) {
  const b = box('crew');
  const run = async (s: Said1, f: FormData): Promise<Said1> => {
    if (to !== 'completed' || !unsentOf(b, jobId)) return setJobStatus(s, f);
    return b.finishWhenSent({ group: `step:${jobId}`, kind: 'crewStep', args: { id: jobId, status: to }, label: `Job ${number}`, href: `/subcontractor/jobs/${jobId}` }) ? { ok: true, message: LATER } : { ok: false, message: b.words.signIn };
  };
  return <ActionForm action={run} label={label} tone={to === 'completed' ? 'primary' : 'quiet'} hidden={{ id: jobId, status: to }} />;
}
/** The next step in the older crew portal. `blocked`: the photo it needs first; one on its way is enough to press it. */
export function FleetStep({ jobId, number, to, label, blocked }: { jobId: string; number: string; to: string; label: string; blocked: string | null }) {
  const b = useUploads(box('fleet'));
  const coming = photosOf(jobId)[to === 'completed' ? 1 : 0]!;
  if (blocked && !b.group(coming).some((j) => j.state !== 'refused')) return <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{blocked}</p>;
  const id = `${jobId}:${to}`;
  const run = async (s: Said1, f: FormData): Promise<Said1> => {
    if (to === 'en_route' || !unsentOf(b, jobId)) return crewStep(s, f);
    places.set(id, { lat: String(f.get('lat') ?? ''), lng: String(f.get('lng') ?? '') });
    return b.finishWhenSent({ group: `step:${jobId}`, kind: 'fleetStep', args: { id }, label: `Job ${number}`, href: `/fleet/jobs/${jobId}` }) ? { ok: true, message: LATER } : { ok: false, message: b.words.signIn };
  };
  return <ClockForm action={run} id={id} mode="in" label={label} />;
}

/**
 * A form that goes with photos or a file. With everything there it saves at once and answers beside the button; with some still on
 * their way it is saved by itself when they arrive, and the person goes on.
 */
export function SaveWithPhotos({ side, save, place, target, kind, fields = {}, href, title, label, tone = 'primary', need, picker, keep = true, children, testId }: {
  side: Side; save: 'evidence' | 'document' | 'problem'; place: string;
  /** the job, fee or claim the files are for, and what it is */ target: string; kind?: string;
  /** sent with the form: ids and choices */ fields?: Record<string, string>;
  /** the page to come back to, and what the tray calls this save: a number, never a name */ href: string; title: string;
  label: string; tone?: 'primary' | 'quiet';
  /** said when there is no file and one is needed */ need?: string;
  picker: { label: ReactNode; hint?: string; max: number; accept?: string; choose?: string; camera?: boolean; testId?: string };
  /** false: the file is a paper about the person and never stays on this device */ keep?: boolean;
  children?: ReactNode; testId?: string;
}) {
  const b = useUploads(box(side));
  const router = useRouter();
  const [said, setSaid] = useState<Said1>({ ok: true, message: '' });
  const [busy, setBusy] = useState(false);
  const key = useRef('');
  const group = `${place}:${target}${kind ? `:${kind}` : ''}`;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const values = { ...fields, ...Object.fromEntries([...new FormData(form)].flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))) };
    const jobs = b.group(group);
    if (need && !jobs.length) return setSaid({ ok: false, message: need });
    if (jobs.some((j) => j.state === 'refused')) return setSaid({ ok: false, message: 'One file was not sent. Press Retry or Remove on it first.' });
    if (b.unsent(group)) {
      const ok = b.finishWhenSent({ group, kind: save, args: values, label: title, href, keep });
      setSaid(ok ? { ok: true, message: 'Saves by itself when the files arrive. You can carry on.' } : { ok: false, message: b.words.signIn });
      if (ok) form.reset();
      return;
    }
    setBusy(true);
    key.current ||= crypto.randomUUID();   // pressed again after a lost answer, it is the same save
    try {
      const r = await SAVES[save](values, b.results(group), key.current);
      setSaid(r);
      if (r.ok) { b.clear(group); form.reset(); router.refresh(); key.current = ''; }
    } catch { setSaid({ ok: false, message: 'Nothing was sent. Check your connection and try again.' }); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="w-full space-y-3" data-testid={testId}>
      {children}
      <MultiPhoto box={b} group={group} sender="photo" args={{ place, id: target, ...(kind ? { kind } : {}) }} label={picker.label} hint={picker.hint} max={picker.max} accept={picker.accept} chooseLabel={picker.choose}
        camera={picker.camera} keep={keep} maxMb={picker.accept?.includes('pdf') ? 15 : 10} buttonClass={quiet} testId={picker.testId} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className={`min-h-11 rounded-md px-4 text-sm font-semibold disabled:opacity-60 ${tone === 'primary' ? 'bg-primary text-primary-foreground' : 'border border-border bg-background text-foreground'}`}>{busy ? 'Saving' : label}</button>
        {said.ok ? <Said text={said.message} at={said} className="text-sm text-emerald-800" /> : said.message && <p role="alert" className="text-sm text-red-800">{said.message}</p>}
      </div>
    </form>
  );
}
