'use client';
import { useEffect } from 'react';
import { startLens } from '@almash/kit/lens/recorder';
import { LENS_SKIP } from '@/lib/lens-skip';
import { cookieChoice } from './ids';

// Lens (REQ-103, kit 0.41.0): clicks, scroll depth and a masked copy of public pages, only after the visitor pressed OK on the
// cookie notice (analytics). Nothing typed is read; portals, account, quote and pay pages are never recorded.
export function Lens() {
  useEffect(() => { startLens({ consent: () => cookieChoice() === 'analytics', skip: LENS_SKIP }); }, []);
  return null;
}
