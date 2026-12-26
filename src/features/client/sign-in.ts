import { safeNext } from '@almash/kit/security';

const LOGIN = /^\/(account|fleet)\/login(\/|\?|$)/;
/** The page wanted before the sign-in (?next=), a path of this site only, or null. Never a sign-in page again. */
export function wantedPage(next: unknown): string | null {
  const p = typeof next === 'string' && next ? safeNext(next, '') : '';
  return p && p !== '/' && !LOGIN.test(p) ? p : null;
}
/** The sign-in page for a page that needs one. */
export const signInFor = (path: string): string => `${path.startsWith('/fleet') ? '/fleet/login' : '/account/login'}?next=${encodeURIComponent(path)}`;
