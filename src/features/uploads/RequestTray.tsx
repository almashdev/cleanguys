'use client';
import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { guestKey } from '@almash/kit/uploads';

const Tray = dynamic(() => import('./Tray').then((m) => m.Tray), { ssr: false });
const none = () => () => undefined;
// the queue notes on the device that somebody used it (kit uploads); without storage it lives in memory and its own page shows it
const visitor = () => { try { return localStorage.getItem('cg-request-uploads-user') ? guestKey('cg') : null; } catch { return null; } };
/** The photos a visitor added to a quote request go on behind them, on whatever page they open next. Nothing loads for a visitor who sent none. */
export function RequestTray() {
  usePathname();   // read again on every page
  const user = useSyncExternalStore(none, visitor, () => null);
  return user ? <Tray side="request" user={user} /> : null;
}
