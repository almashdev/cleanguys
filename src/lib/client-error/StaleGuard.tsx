'use client';
import { useEffect } from 'react';
import { reloadIfStale } from './recover';

// Anywhere on a page, an error or a promise nobody caught that comes from an older deploy (a server action or a chunk
// the new build does not have) reloads the page once instead of leaving it broken (ported from CarmaCars Release 46).
export function StaleGuard() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => { reloadIfStale(e.error ?? e.message); };
    const onReject = (e: PromiseRejectionEvent) => { if (reloadIfStale(e.reason)) e.preventDefault(); };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onReject);
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onReject); };
  }, []);
  return null;
}
