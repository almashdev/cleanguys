'use client';
import { useState } from 'react';

/** The client's own link: copy it, or open the phone's share sheet where there is one. */
export function ShareLink({ url, text }: { url: string; text: string }) {
  const [said, setSaid] = useState('');
  const copy = async () => { try { await navigator.clipboard.writeText(url); setSaid('Copied.'); } catch { setSaid('Press and hold the link to copy it.'); } };
  const share = async () => {
    if (!navigator.share) return copy();
    try { await navigator.share({ text, url }); } catch { /* closed without sharing */ }
  };
  const btn = 'inline-flex min-h-12 items-center rounded-md px-5 font-semibold';
  return (
    <div className="space-y-3">
      <input readOnly value={url} aria-label="Your link" onFocus={(e) => e.currentTarget.select()} className="block min-h-12 w-full rounded-md border border-border bg-secondary px-3 text-sm text-foreground" />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={share} className={`${btn} bg-primary text-primary-foreground`}>Share</button>
        <button type="button" onClick={copy} className={`${btn} border border-border bg-background text-foreground`}>Copy the link</button>
        <span role="status" className="text-sm font-semibold text-emerald-800">{said}</span>
      </div>
    </div>
  );
}
