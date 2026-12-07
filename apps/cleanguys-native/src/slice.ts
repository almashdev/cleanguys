import type { ComponentType } from 'react';
import type { Portal } from '@almash/kit/native-app/PortalShell';
import type { Role } from './api';

// One slice per part of the website (public pages, client, crew, partners, staff, Admin). A slice is one file in
// src/slices/ that exports `slice`; src/slices/index.ts joins them. Slices never edit App.tsx or each other's files.
export type ScreenProps = { params: Record<string, string> };
export interface ScreenDef { title: string; Component: ComponentType<ScreenProps> }
/** A way to sign in, shown on the Account tab when this phone holds no sign-in for the role. */
export interface AuthMethod { role: Role; label: string; blurb: string; Component: ComponentType<{ onDone: () => void }>; probe?: () => Promise<boolean> }
export interface Slice {
  /** Portals with their tabs (a tab's render shows a list or page; detail pages open through useGo). */
  portals: Portal[];
  auth: AuthMethod[];
  /** Detail screens by name; the name is the screen file's name (parity.json maps site routes to these). */
  screens: Record<string, ScreenDef>;
  /** Site path pattern to screen name, for links from emails and texts and for in-app links: '/account/jobs/:id' -> 'Job'. */
  links: Record<string, string>;
}
export const emptySlice: Slice = { portals: [], auth: [], screens: {}, links: {} };
