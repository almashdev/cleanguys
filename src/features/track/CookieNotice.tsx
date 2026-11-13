'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { cookieChoice, setCookieChoice } from './ids';

// The cookie notice: essential by default, analytics only on Accept. The choice is kept in the browser and can be
// changed from the footer link at any time.
export function CookieNotice() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => setOpen(cookieChoice() === null);
    check();
    const reopen = () => setOpen(true);
    window.addEventListener('cg:cookie-settings', reopen);
    return () => window.removeEventListener('cg:cookie-settings', reopen);
  }, []);
  if (!open) return null;
  const choose = (c: 'analytics' | 'essential') => { setCookieChoice(c); setOpen(false); };
  return (
    <div role="region" aria-label="Cookie notice" className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background p-4 shadow-lg">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-foreground">We use our own essential cookies to run this site. With your OK we also measure which pages help, with no third-party trackers. <Link href="/privacy" className="underline">Privacy policy</Link></p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => choose('essential')} className="min-h-11 rounded-md border border-border px-4 text-sm font-semibold text-foreground">Essential only</button>
          <button type="button" onClick={() => choose('analytics')} className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Accept</button>
        </div>
      </div>
    </div>
  );
}
export function CookieSettingsLink({ className }: { className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event('cg:cookie-settings'))}>Cookie settings</button>;
}
