'use client';
import { useLayoutEffect } from 'react';
import { useRouter } from 'next/navigation';
import { guestKey } from '@almash/kit/uploads';
import { MultiPhoto } from '@almash/kit/uploads/picker';
import { box } from '@/features/uploads/boxes';

/** The photos on the client's private request page, with a button to add more while the request is open. */
export function RequestPhotos({ token, count, max, canAdd }: { token: string; count: number; max: number; canAdd: boolean }) {
  const router = useRouter();
  const b = box('request');
  useLayoutEffect(() => { void b.setUser(guestKey('cg')); return b.onSaved(() => router.refresh()); }, [b, router]);
  if (!count && !canAdd) return null;
  return (
    <section className="mt-10" aria-labelledby="photos_h">
      <h2 id="photos_h" className="font-heading text-2xl font-bold text-foreground">Photos</h2>
      {count ? null : <p className="mt-2 text-lg text-muted-foreground">No photos yet. A photo of the work helps us price it without a visit.</p>}
      <ul className="mt-4 flex flex-wrap gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind this link */}
        {Array.from({ length: count }, (_, i) => <li key={i}><a href={`/my-request/${token}/photo/${i + 1}`} target="_blank" rel="noopener noreferrer"><img src={`/my-request/${token}/photo/${i + 1}`} alt={`Your photo ${i + 1}`} className="h-28 w-28 rounded-lg border border-border object-cover" /></a></li>)}
      </ul>
      {canAdd && count < max ? <div className="mt-4 text-base"><MultiPhoto box={b} group={`request:${token}`} sender="request" args={{ token }} alone already={count} max={max} maxMb={10} label="Add more photos" hint={`Up to ${max} in all. They send while you carry on.`} testId="request-photo" /></div> : null}
    </section>
  );
}
