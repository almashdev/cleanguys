/** The cookie that holds the key of an Admin's look at an account (src/server/view-as.ts). The proxy reads only that it is there. */
export const VIEW_COOKIE = (secure: boolean) => (secure ? '__Host-cg_view' : 'cg_view');
export const LOOKING = 'You are looking at this account as an Admin. Nothing can be changed here.';

// While that cookie is there nothing is written from the site, in one place: the proxy asks lookRefuses() before every page, action and
// route. A server action is a POST to the page it is on. The database refuses too (0245); this covers what is written elsewhere
// (payments, sign-ins, files). src/lib/view-cookie.test.ts walks every route and action file, so a new one is decided there.
/** The team's own side: an Admin keeps working there while a look is open in another tab. */
const TEAM = /^\/(staff|admin|sso|staff-restore|api\/staff)(\/|$)/;
/** Called by a machine with its own key or signature, never by this browser's cookie. */
const MACHINE = /^\/(internal|api\/webhooks|api\/jobs|api\/m\/v1|api\/agent)(\/|$)/;
/** Opening these writes: the payout account is read again and kept, a sign-in opens, an address is unsubscribed. */
const WRITES_ON_GET = /^\/(subcontractor\/payouts\/return|account\/almash\/(start|callback)|investor\/in\/[^/]+|api\/unsubscribe)\/?$/;
export function lookRefuses(method: string, path: string, referer: string | null): boolean {
  if (TEAM.test(path) || MACHINE.test(path)) return false;
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return WRITES_ON_GET.test(path);
  // routes that both sides use (the guide, a picture, an error report) belong to the page they are called from
  if (path.startsWith('/api/') && referer) { try { if (TEAM.test(new URL(referer).pathname)) return false; } catch { /* not an address: refused */ } }
  return true;
}
