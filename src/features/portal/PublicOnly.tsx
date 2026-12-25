'use client';
import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { isPortal } from './paths';

/** Keeps the public header, footer, chat and games off the signed-in portals. It reads the page in the browser too, since
 *  the root layout does not draw again when a person signs in and goes on. */
export function PublicOnly({ children }: { children: ReactNode }) { return isPortal(usePathname()) ? null : children; }
