import 'server-only';
import { pushSender as kitPushSender, type PushSender as KitPushSender } from '@almash/kit/push';
import { env } from '@/lib/env';

// Phone alerts: Firebase when the service account is set; outside production a fake that accepts every alert (a token
// starting "gone-" answers gone, "refuse-" refused, so the outcomes can be tested); in production without the account the
// queue waits (docs/apps/native-publish.md says what to add). `refresh`: an alert also wakes the app, which renews its widget (REQ-120).
export type PushSender = KitPushSender;
export function pushSender(): PushSender | null {
  return kitPushSender(process.env.FCM_SERVICE_ACCOUNT, { name: 'CleanGuys', color: '#007C7A', refresh: true }, { fake: env.appEnv !== 'production' });
}
