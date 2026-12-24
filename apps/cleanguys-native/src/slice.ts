import type { ComponentType, ReactNode } from 'react';
import type { IconName, ViewId } from './menu';
import type { Answer, Role } from './api';

// One slice per part of the website (public pages, client, crew, partners, staff, Admin). A slice is one file in
// src/slices/ that exports `slice`; src/slices/index.ts joins them. Slices never edit App.tsx or each other's files.
export type ScreenProps = { params: Record<string, string> };
export interface ScreenDef { title: string; Component: ComponentType<ScreenProps> }
/** A way to sign in, shown on the Account tab when this phone holds no sign-in for the role. */
export interface AuthMethod { role: Role; label: string; blurb: string; Component: ComponentType<{ onDone: () => void }>; probe?: () => Promise<boolean> }
/** A tab of a portal: `path` is the website page it shows, `fns` the staff roles that see it (none: everyone). The shell adds the All tab. */
export interface Tab { id: string; label: string; icon: IconName; path: string; fns?: string[]; render: () => ReactNode }
export interface Portal { id: ViewId; tabs: Tab[] }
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
/** Whether a sign-in still stands after its probe: only the server's own refusal ends it, never a lost signal or a fault. */
export const stillIn = (r: Answer<unknown>): boolean => r.ok || r.code !== 'auth';
