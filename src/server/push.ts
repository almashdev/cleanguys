import 'server-only';
import { server } from '@/lib/db';
import { pushSender } from '@/integrations/push';
import type { FcmDue } from '@almash/kit/push';

// Phone alerts leave from the minute tick: up to 50 due alerts, each through Firebase, the outcomes recorded (a removed
// app forgets its phone). Without the Firebase key in production the queue waits (docs/apps/native-publish.md).
export async function runPush(): Promise<{ sent: number; waiting?: boolean }> {
  const sender = pushSender();
  if (!sender) return { sent: 0, waiting: true };
  const due = await server<{ rows: Array<FcmDue & { id: number }> }>('push_due', { limit: 50 });
  const results: Array<Record<string, unknown>> = [];
  for (const d of due.rows) results.push({ id: d.id, ...(await sender.send(d)) });
  if (results.length) await server('push_result', { results });
  return { sent: results.filter((r) => r.outcome === 'sent').length };
}
