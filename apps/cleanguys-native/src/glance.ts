import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { addPushToStartTokenListener } from 'expo-widgets';
import { report } from '@almash/kit/native-app/problem';
import { createGlance, type GlanceAnswer, type HomeWidget, type LiveFactory } from '@almash/kit/native-app/glance';
import { api, getRoles, onWrite, platform } from './session';
import { fcmToken } from './push';
import { changesGlance, GLANCE_ROLES } from './quick';
import home from './widgets/glance';
import live from './widgets/live';
import { look } from './widgets/look';

// The Home Screen and Lock Screen widget, and the card on the Lock Screen and in the Dynamic Island (REQ-120). The words come
// from the site (src/features/mobile/glance-view.ts). A keychain that is still locked throws, which leaves everything as it is.
const first = async () => { const held = await getRoles(); return { held, role: GLANCE_ROLES.find((r) => held.includes(r)) }; };
const forget = async (token: string | null) => { if (token) await api.call('public', 'POST', '/glance/forget', { token }); };
export const glance = createGlance({
  platform, app: Constants.expoConfig?.version ?? '0.0.0', look, home: home as HomeWidget | null, live: live as LiveFactory | null,
  onStartToken: addPushToStartTokenListener,
  phone: async () => (Device.isDevice ? fcmToken() : null),
  async read(p): Promise<GlanceAnswer> {
    const { held, role } = await first();
    if (!role) { await forget(p.token); return held.length ? { view: { at: '', board: null, live: [] }, showing: null, seen: [] } : 'out'; }
    const r = await api.call<Exclude<GlanceAnswer, 'out' | null>>(role, 'POST', role === 'client' ? '/glance' : `/${role}/glance`, p);
    if (r.ok) return r.data;
    if (r.code !== 'auth') return null;
    await forget(p.token); return 'out';
  },
  async card(c) {
    const { role } = await first();
    if (role !== 'crew' && role !== 'client') return;
    const r = await api.call(role, 'POST', role === 'crew' ? '/crew/glance/card' : '/glance/card', c);
    if (!r.ok) throw new Error(`glance card: ${r.code}`);
  },
  report: (e, part) => report(e, `glance ${part}`)
});
onWrite((method, path) => { if (changesGlance(method, path)) void glance.run(true); });
