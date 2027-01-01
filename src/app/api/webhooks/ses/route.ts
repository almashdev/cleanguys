import { isSnsUrl, sesEvents, verifySns } from '@almash/kit/email';
import { server } from '@/lib/db';

// Bounces and complaints from Amazon SES, sent by its SNS topic. The signature is checked on the raw body, and only our own topic is
// heard; anything else is refused. The topic can carry the mail of other companies: the database acts on ours only. The address gets no more email, and a To do asks the right desk to reach the person another way
// (app.mail_event, 0212). The topic is SES_EVENTS_TOPIC_ARN, or the one the server shares (SES_SNS_TOPIC_ARN). Without either the
// route is shut. A notice older than an hour is refused: a recorded one cannot be sent again later.
export const dynamic = 'force-dynamic';
const no = (status: number, error: string) => Response.json({ error }, { status });
export async function POST(req: Request): Promise<Response> {
  const topicArn = process.env.SES_EVENTS_TOPIC_ARN || process.env.SES_SNS_TOPIC_ARN;
  if (!topicArn) return no(503, 'not configured');
  const raw = await req.text();
  const v = raw.length < 300_000 ? await verifySns(raw, { topicArn }) : null;
  if (!v?.ok) return no(403, 'refused');
  const m = v.message, age = Date.now() - Date.parse(String(m.Timestamp));
  if (!(age < 3_600_000)) return no(403, 'too old');
  if (m.Type === 'SubscriptionConfirmation') {
    if (!isSnsUrl(m.SubscribeURL)) return no(403, 'refused');
    if (!(await fetch(m.SubscribeURL, { redirect: 'error', signal: AbortSignal.timeout(8000) })).ok) return no(502, 'not confirmed');
  } else if (m.Type === 'Notification') await server('mail_event', { events: sesEvents(m.Message).map(({ kind, email, messageId }) => ({ kind, email, message_id: messageId })) });
  return Response.json({ ok: true });
}
