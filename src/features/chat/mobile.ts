import { chatClient, chatVisitor, fromClient } from '@/server/chat';
import { clientOf } from '@/lib/supabase/token';
import { bearerToken } from '@/features/mobile/contract';
import { rateHit, rateKey } from '@/server/request';
import { done, fail } from '@/features/mobile/respond';

// Live chat for the phone app (REQ-094): the visitor's route of the website (src/app/api/chat/route.ts) with its limits
// (20 a minute for open, send and contact, 120 for polling and typing per address). The same chatVisitor answers, with no
// model call: the rules agent, the site's facts and FAQ, and a person when it cannot answer.
export async function chatAnswer(req: Request, body: unknown): Promise<Response> {
  const o = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  if (!o) return fail('Chat is not available right now.', 'bad_request', 400);
  const key = await rateKey(req.headers);
  const heavy = o.action === 'send' || o.action === 'open' || o.action === 'contact';
  if (!(await rateHit(heavy ? 'chat_send' : 'chat_poll', key, heavy ? 20 : 120, '1 minute'))) return fail('Slow down a little, then try again.', 'rate', 429, { 'retry-after': '30' });
  // a signed-in client's app sends the sign-in with the opening (apps/cleanguys-native/src/api.ts)
  const jwt = o.action === 'open' ? bearerToken(req.headers.get('authorization'), 'client') : null;
  const me = jwt ? await chatClient(await clientOf(jwt).catch(() => null)) : null;
  return done(await chatVisitor(fromClient(o, me), req.headers));
}
