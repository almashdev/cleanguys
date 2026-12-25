'use client';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UploadTray } from '@almash/kit/uploads/tray';
import { box, forget, type Side } from './boxes';

/** What is still on its way, on every page of a portal. `user` is the account's id, never an address. */
export function Tray({ side, user }: { side: Side; user?: string }) {
  const router = useRouter();
  // at once, not after the next paint: a photo picked in between would find nobody signed in
  useLayoutEffect(() => { if (user !== undefined) void box(side).setUser(user); }, [side, user]);
  return <UploadTray box={box(side)} user={user} onSaved={() => router.refresh()} link={(href, text, c) => <Link href={href} className={c}>{text}</Link>} />;
}

/** A Sign out button that takes the person's waiting photos off this device first. */
export function SignOutForm({ side, action, className, children }: { side: Side; action: string | (() => Promise<void>); className?: string; children: ReactNode }) {
  const wiped = useRef(false);
  return (
    <form action={action} method={typeof action === 'string' ? 'post' : undefined} className={className} onSubmit={(e) => {
      if (wiped.current) return;
      e.preventDefault();
      const f = e.currentTarget;
      void forget(side).then(() => { wiped.current = true; f.requestSubmit(); });
    }}>{children}</form>
  );
}
