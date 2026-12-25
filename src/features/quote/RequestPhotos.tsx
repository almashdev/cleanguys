'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera } from 'lucide-react';
import { sendPhoto, shrinkPhoto, UNREADABLE } from './photos-client';

/** The photos on the client's private request page, with a button to add more while the request is open. */
export function RequestPhotos({ token, count, max, canAdd }: { token: string; count: number; max: number; canAdd: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const room = Math.max(max - count, 0);
  async function add(list: FileList | null) {
    if (!list?.length || busy) return;
    const files = [...list];
    const notes = files.length > room ? [`You can add up to ${max} photos.`] : [];
    setBusy(true); setNote('');
    for (const f of files.slice(0, room)) {
      const small = await shrinkPhoto(f);
      if (!small) { notes.push(`${f.name} ${UNREADABLE}`); continue; }
      const r = await sendPhoto(token, small);
      if (!r.ok) { notes.push(r.message); break; }
    }
    setNote(notes.join(' ')); setBusy(false);
    router.refresh();
  }
  if (!count && !canAdd) return null;
  return (
    <section className="mt-10" aria-labelledby="photos_h">
      <h2 id="photos_h" className="font-heading text-2xl font-bold text-foreground">Photos</h2>
      {count ? null : <p className="mt-2 text-lg text-muted-foreground">No photos yet. A photo of the work helps us price it without a visit.</p>}
      <ul className="mt-4 flex flex-wrap gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind this link */}
        {Array.from({ length: count }, (_, i) => <li key={i}><a href={`/my-request/${token}/photo/${i + 1}`} target="_blank" rel="noopener noreferrer"><img src={`/my-request/${token}/photo/${i + 1}`} alt={`Your photo ${i + 1}`} className="h-28 w-28 rounded-lg border border-border object-cover" /></a></li>)}
        {canAdd && room > 0 ? (
          <li>
            <label className="flex h-28 w-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-input text-base text-foreground has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50">
              <Camera className="h-6 w-6 text-primary" aria-hidden="true" />{busy ? 'Adding' : 'Add photos'}
              <input type="file" accept="image/*" multiple disabled={busy} title={busy ? 'One moment: your photos are being added.' : undefined} className="sr-only" data-testid="request-photo-input" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
            </label>
          </li>
        ) : null}
      </ul>
      {note ? <p role="alert" className="mt-3 text-base text-destructive">{note}</p> : null}
    </section>
  );
}
