import { server } from '@/lib/db';
import type { MobileRoute } from '../contract';
import { glanceView, type GlanceFacts } from '../glance-view';
import { done, fail, type MobileCtx, type MobileModule } from '../respond';
import { staffDoor } from './staff';

// The widget and the Lock Screen and Dynamic Island card (REQ-120). The app posts the phone it runs on and gets the
// person's view back; it tells when a card runs, was swiped away or is over; and a phone nobody is signed in on is forgotten.
// The database works out whose phone it is from the sign-in, never from the body (0143 app.glance_who).
const r = (path: string, auth: MobileRoute['auth'], perMinute: number, what: string, extra: Partial<MobileRoute> = {}): MobileRoute => ({ method: 'POST', path, auth, perMinute, what, ...extra });
export const GLANCE_ROUTES = [
  r('/glance', 'client', 30, 'Client: this phone, and what its widget and card show'),
  r('/crew/glance', 'crew', 30, 'Crew: this phone, and what its widget and card show'),
  r('/staff/glance', 'module', 30, 'Staff: this phone, and what its widget shows'),
  r('/glance/card', 'client', 30, 'Client: a card runs on this phone, or is over'),
  r('/crew/glance/card', 'crew', 30, 'Crew: a card runs on this phone, or is over'),
  r('/glance/forget', 'public', 20, 'Nobody is signed in on this phone: forget it', { noAttest: 'It only forgets the phone whose own secret alert address it carries' })
] as const satisfies readonly MobileRoute[];

const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
const text = (v: unknown, n: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= n && !/\s/.test(v) ? v : null);
const HEX = /^[0-9a-f]{20,600}$/i;
const hex = (v: unknown) => { const s = text(v, 600); return s && HEX.test(s) ? s : null; };
/** What the app may say about its phone. No token: the view is still answered, nothing is kept. */
export function readPhone(b: unknown) {
  const o = obj(b); const token = text(o.token, 4096);
  return { token: token && token.length >= 20 ? token : null, platform: o.platform === 'android' ? 'android' : 'ios', app: /^\d{1,4}(\.\d{1,4}){1,2}$/.test(String(o.app)) ? String(o.app) : null, start: hex(o.start), draws: o.draws !== false };
}
export function readCard(b: unknown): Record<string, unknown> | null {
  const o = obj(b); const token = text(o.token, 4096);
  if (!token || token.length < 20) return null;
  if (o.over === 'swiped' || o.over === 'done') return { token, over: o.over };
  const key = text(o.key, 100); const activity = text(o.activity, 80);
  return key && /^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$/.test(key) && activity ? { token, key, activity, live: hex(o.live) } : null;
}

async function open(who: Record<string, unknown>, body: unknown, ask: typeof server = server): Promise<Response> {
  const a = await ask<{ showing: string | null; seen: string[]; facts: GlanceFacts }>('glance_open', { ...readPhone(body), ...who });
  const { view, refused } = glanceView(a.facts);
  // what was refused and why, never the words themselves
  if (refused.length) console.warn(`glance ${a.facts.kind}: ${refused.join('; ')}`);
  return done({ view, showing: a.showing, seen: a.seen });
}
async function handle(ctx: MobileCtx): Promise<Response> {
  const who = { kind: ctx.route.auth, email: ctx.email, session: ctx.session };
  switch (ctx.route.path) {
    case '/glance': case '/crew/glance': return open(who, ctx.body, ctx.call as typeof server | undefined);
    // a suspended person gets through to the database, whose "sign in again" makes the app empty the widget
    case '/staff/glance': return staffDoor(ctx, (me) => open({ kind: 'staff', staff_id: me.id }, ctx.body), { suspended: true });
    case '/glance/card': case '/crew/glance/card': {
      const c = readCard(ctx.body);
      return c ? done(await (ctx.call ?? server)('glance_card', { ...c, ...who })) : fail('That is not a card.', 'bad_request', 400);
    }
    case '/glance/forget': {
      const token = readPhone(ctx.body).token;
      return done(token ? await server('glance_forget', { token }) : { n: 0 });
    }
  }
  return fail('Not found.', 'not_found', 404);
}
export const mobileModule: MobileModule = { routes: GLANCE_ROUTES, handle };
