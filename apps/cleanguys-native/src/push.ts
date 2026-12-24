import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { getInitialNotification, getMessaging, getToken, onNotificationOpenedApp, onTokenRefresh, registerDeviceForRemoteMessages } from '@react-native-firebase/messaging';
import { alertPath } from './links';
import { api, platform } from './session';

// Phone alerts: the site sends through Firebase Cloud Messaging on both platforms (@almash/kit/push; iPhone through
// APNs with the key in Firebase), so the app registers its FCM token, never the raw APNs one. The topics and quiet hours
// are the person's notification choices on the server. Standard file from the kit (node_modules/@almash/kit/bin/native-app-scaffold.mjs).
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }) });

async function fcmToken(): Promise<string> {
  if (platform === 'ios') await registerDeviceForRemoteMessages(getMessaging());
  return getToken(getMessaging());
}
const device = () => Device.modelName ?? 'Phone';

export async function turnOnAlerts(): Promise<{ ok: boolean; message: string }> {
  if (!Device.isDevice) return { ok: false, message: 'Alerts work on a phone, not a simulator.' };
  const cur = await Notifications.getPermissionsAsync();
  const p = cur.granted ? cur : await Notifications.requestPermissionsAsync();
  if (!p.granted) return { ok: false, message: 'Alerts are off for CleanGuys in your phone settings. Turn them on there, then try again.' };
  const r = await api.pushRegister(await fcmToken(), platform, device());
  if (!r.ok) return { ok: false, message: r.error };
  await api.pushTest();   // the first alert proves the road works end to end
  return { ok: true, message: 'Alerts are on for this phone. A test alert is on its way.' };
}
let stopRefresh: (() => void) | null = null;
/** Re-register on every start and whenever Firebase rotates the token, so alerts never stop silently. */
export async function refreshAlerts(): Promise<void> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted && Device.isDevice) await api.pushRegister(await fcmToken(), platform, device());
  stopRefresh?.();
  stopRefresh = onTokenRefresh(getMessaging(), (t: string) => { void api.pushRegister(t, platform, device()); });
}
export async function turnOffAlerts(): Promise<void> {
  const t = Device.isDevice ? await fcmToken().catch(() => null) : null;
  await api.pushRemove(t);
}

/** Calls `open` with the site path of an alert the person taps, also the one that started the app. Firebase reports an alert
 *  it showed itself, expo-notifications one shown while the app was open; the same tap reported by both opens once. */
export function onAlertTap(open: (path: string) => void): () => void {
  let last = { path: '', at: 0 };
  const tap = (data: unknown) => {
    const path = alertPath(data); if (!path || (path === last.path && Date.now() - last.at < 4000)) return;
    last = { path, at: Date.now() }; open(path);
  };
  const dataOf = (r: Notifications.NotificationResponse | null) => { const q = r?.notification.request; const t = q?.trigger as { payload?: unknown; remoteMessage?: { data?: unknown } } | null | undefined; return alertPath(q?.content.data) ? q?.content.data : t?.payload ?? t?.remoteMessage?.data; };
  getInitialNotification(getMessaging()).then((m) => tap(m?.data)).catch(() => {});
  const a = onNotificationOpenedApp(getMessaging(), (m) => tap(m?.data));
  const b = Notifications.addNotificationResponseReceivedListener((r) => tap(dataOf(r)));
  return () => { a(); b.remove(); };
}
