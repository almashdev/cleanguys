import 'server-only';
import { runLive, type LivePhone } from '@almash/kit/glance';
import { server } from '@/lib/db';
import { pushSender } from '@/integrations/push';
import { GLANCE_MIN_APP, glanceView, LOOK, type GlanceFacts } from '@/features/mobile/glance-view';

// The Lock Screen and Dynamic Island card while the app is closed (REQ-120): each minute the phones that are due or that a
// change just touched (0101) are looked at, and a card is started, changed or ended through Firebase.
export async function runGlance() {
  const sender = pushSender();
  if (!sender) return { waiting: true };
  return runLive({
    due: (limit) => server<LivePhone[]>('glance_due', { limit }),
    view: async (who) => glanceView(await server<GlanceFacts>('glance_facts', { who })).view,
    send: (d) => sender.sendLive(d),
    done: (results) => server('glance_result', { results })
  }, { look: LOOK, minApp: GLANCE_MIN_APP });
}
