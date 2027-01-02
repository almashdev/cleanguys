import 'server-only';
import { randomInt, randomUUID } from 'node:crypto';
import { sha256 } from '@almash/kit/auth';
import { DEMO_COPY, DEMO_WRITES, demoAnswer, DemoRefusal, type DemoState } from '@/features/mobile/demo-crew';
import type { MobileRoute } from '@/features/mobile/contract';
import { done, fail } from '@/features/mobile/respond';
import type { SubCall } from '@/features/subs/glue';
import { Refusal, server } from '@/lib/db';

// The app store reviewer's sign-in (0281): a code an Admin made opens the made-up company of features/mobile/demo-crew.ts.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** A new code, three groups of four letters and digits nobody mixes up (31 to the power 12). Shown once; the database keeps its hash. */
export const newDemoCode = (): string => Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
export const demoCodeHash = (code: string): string => sha256(code.toUpperCase().replace(/[^A-Z0-9]/g, ''));

/** A demo sign-in's request: the answer when it never reaches the crew's own code, or the call those pages ask in place of the database. */
export async function demoCrew(route: MobileRoute, session: string, body: unknown): Promise<Response | SubCall> {
  if (route.path === '/crew/sign-out') { await server('crew_demo_end', { session }); return done({}); }
  if (route.path === '/crew/push/remove') return done({ n: 0 });
  let state = await server<DemoState>('crew_demo_state', { session });   // refuses an ended sign-in
  if (route.path === '/crew/delete') {
    if (String((body as { confirm?: unknown } | null)?.confirm ?? '').trim().toLowerCase() !== 'delete') return fail('Type DELETE to confirm.', 'refused', 422);
    await server('crew_demo_end', { session }); return done({ message: DEMO_COPY.left });
  }
  // a photo is taken and thrown away: refused, it would stay on the phone and hold Job done back for good (apps uploads.ts, step)
  if (route.path === '/crew/jobs/:id/photos') return done({ upload: randomUUID() });
  if (route.method === 'POST' && !DEMO_WRITES.has(route.path)) return fail(DEMO_COPY.notKept, 'refused', 422);
  return (async (name, p = {}) => {
    try {
      const a = demoAnswer(name, p, state);
      if (a.state && a.state !== state) { state = a.state; await server('crew_demo_state', { session, state }); }
      return a.data;
    } catch (e) { if (e instanceof DemoRefusal) throw new Refusal(e.message, 'P0001'); throw e; }
  }) as SubCall;
}
