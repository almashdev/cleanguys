import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { getMessaging, getToken, registerDeviceForRemoteMessages } from '@react-native-firebase/messaging';
import { platform } from '../../session';
import { fleet } from './data';

// Phone alerts for a fleet sign-in: the same Firebase road as the crew's (src/push.ts), on the fleet routes.
const device = () => Device.modelName ?? 'Phone';
async function fcmToken(): Promise<string> { if (platform === 'ios') await registerDeviceForRemoteMessages(getMessaging()); return getToken(getMessaging()); }
export async function fleetAlertsOn(): Promise<{ ok: boolean; message: string }> {
  if (!Device.isDevice) return { ok: false, message: 'Alerts work on a phone, not a simulator.' };
  const cur = await Notifications.getPermissionsAsync();
  const p = cur.granted ? cur : await Notifications.requestPermissionsAsync();
  if (!p.granted) return { ok: false, message: 'Alerts are off for CleanGuys in your phone settings. Turn them on there, then try again.' };
  const r = await fleet.pushRegister(await fcmToken(), platform, device());
  if (!r.ok) return { ok: false, message: r.error };
  await fleet.pushTest();
  return { ok: true, message: 'Alerts are on for this phone. A test alert is on its way.' };
}
export async function fleetAlertsOff(): Promise<void> { await fleet.pushRemove(Device.isDevice ? await fcmToken().catch(() => null) : null); }
