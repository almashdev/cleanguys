'use client';
import { useState } from 'react';
import { ActionForm } from '@/features/staff/ActionForm';
import type { ActionState } from '@/server/actions/staff';

/** A form that makes one thing however often it is pressed: the key stays the same until the save went through. */
export function OnceForm({ action, label, requestKey, onDone, children }: { action: (s: ActionState, f: FormData) => Promise<ActionState>; label: string; requestKey: string; onDone?: () => void; children: React.ReactNode }) {
  const [key, setKey] = useState(requestKey);
  return <ActionForm label={label} hidden={{ request_key: key }} action={async (s, f) => {
    const r = await action(s, f);
    if (r.ok) { setKey(crypto.randomUUID()); onDone?.(); }
    return r;
  }}>{children}</ActionForm>;
}
