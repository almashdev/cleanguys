'use client';
import { useState } from 'react';

// The member tag with a copy button (the Work chats step).
export function CopyTag({ tag }: { tag: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <code className="break-all rounded bg-slate-100 px-2 py-1 text-base font-semibold" data-testid="member-tag">{tag}</code>
      <button type="button" className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold" onClick={() => { void navigator.clipboard?.writeText(tag).then(() => setDone(true)).catch(() => setDone(false)); }}>{done ? 'Copied' : 'Copy'}</button>
    </span>
  );
}
