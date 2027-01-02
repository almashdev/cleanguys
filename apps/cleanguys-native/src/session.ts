import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { createApi, type Role, type Tokens, type TokenStore } from './api';
import { startSaved } from '@almash/kit/native-app/saved-files';
import { attest } from './attest';
import { KEEP, STRIP } from './kept';

// Tokens live in the Keychain or Keystore only (never AsyncStorage), readable only while the phone is unlocked, on this
// phone only. A person is a client or a crew member, never both on one phone: `role` says which.
const K = { refresh: 'cleanguys.refresh', roles: 'cleanguys.roles', lock: 'cleanguys.biometric', fns: 'cleanguys.fns', token: (r: Role) => `cleanguys.token.${r}` };
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export type { Role };
const ROLES: Role[] = ['client', 'crew', 'staff', 'fleet', 'investor'];
const get = (k: string) => SecureStore.getItemAsync(k, opts);
const put = (k: string, v: string | null) => (v ? SecureStore.setItemAsync(k, v, opts) : SecureStore.deleteItemAsync(k, opts));

/** The portals this phone is signed in to. One phone may hold several (a staff member who is also a client). */
export async function getRoles(): Promise<Role[]> { const r = (await get(K.roles)) ?? ''; return ROLES.filter((x) => r.split(',').includes(x)); }
async function setRoles(list: Role[]) { await put(K.roles, list.length ? list.join(',') : null); }
const goneListeners = new Set<(role: Role | null) => unknown>();
/** Told when a sign-in ends or another one takes its place, so nothing of that person waits on this phone (src/uploads.ts). Null: all of them. */
export const onRoleGone = (l: (role: Role | null) => unknown): void => { goneListeners.add(l); };
const gone = async (role: Role | null): Promise<void> => { for (const l of goneListeners) await l(role); };
/** Keep a role's token after a sign-in (the client's refresh token goes with it). */
export async function saveToken(role: Role, token: string, refresh?: string): Promise<void> {
  const was = await get(K.token(role)); if (was && was !== token) await saved.forget(was);
  // the earlier person's photos are dropped before the new token is there, so none can go out with it
  await keepToken(role, null, refresh); await gone(role); await keepToken(role, token, refresh);
}
async function keepToken(role: Role, token: string | null, refresh?: string): Promise<void> {
  await put(K.token(role), token); if (role === 'client') await put(K.refresh, refresh ?? null);
  await setRoles([...new Set([...(await getRoles()), role])]);
}
export const saveClient = (t: Tokens) => saveToken('client', t.token, t.refresh_token);
export const saveCrew = (token: string) => saveToken('crew', token);
export async function clearRole(role: Role): Promise<void> {
  const was = await get(K.token(role)); if (was) await saved.forget(was);
  await put(K.token(role), null); if (role === 'client') await put(K.refresh, null);
  await setRoles((await getRoles()).filter((x) => x !== role));
  await gone(role);
}
export async function clearAll(): Promise<void> { await saved.forget(); await Promise.all([...ROLES.map((r) => put(K.token(r), null)), put(K.refresh, null), put(K.roles, null), put(K.fns, null)]); await gone(null); }

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
export const apiBase = extra.apiBase ?? 'https://cleanguys.ca/api/m/v1';
export const apiBuild = extra.build ?? 1;
/** What was opened before opens with no signal, for the person who opened it (src/kept.ts). */
const saved = startSaved({ base: apiBase, keep: KEEP, strip: STRIP, version: Constants.expoConfig?.version ?? '0' });
// An Admin looks at an account (the site's server/view-as.ts): its key stands in for the sign-in of that portal, in memory only, so closing
// the app ends it here. Nothing is sent or kept meanwhile; this phone's own sign-ins stay as they are.
export interface Look { role: 'client' | 'crew'; key: string; name: string; ends_at: string }
let look: Look | null = null;
const lookers = new Set<() => void>();
export const lookNow = (): Look | null => look;
export const onLook = (l: () => void): (() => void) => { lookers.add(l); return () => { lookers.delete(l); }; };
export const LOOKING = 'You are looking at this account as an Admin. Nothing can be changed here.';
export function startLook(l: { key: string; kind: string; name: string; ends_at: string }): void { look = { role: l.kind === 'crew' ? 'crew' : 'client', key: l.key, name: l.name, ends_at: l.ends_at }; lookers.forEach((x) => x()); }
export async function stopLook(): Promise<void> {
  const was = look; if (!was) return;
  look = null; lookers.forEach((x) => x());
  // a photo or form that was tried meanwhile never goes out
  if (!(await getRoles()).includes(was.role)) await gone(was.role);
  await call('staff', 'POST', '/admin/act', { name: 'stopLook', params: { key: was.key } });
}

const store: TokenStore = {
  get: async (who) => (look ? (who === look.role ? look.key : null) : get(K.token(who))),
  async refresh() {
    if (look) return null;
    const r = await get(K.refresh); if (!r) return null;
    const a = await createApi(apiBase, apiBuild, { get: async () => null, refresh: async () => null }).refresh(r);
    // only the server's refusal ends the client's sign-in; no signal or a fault leaves it, and never touches another portal's
    if (!a.ok) { if (a.code === 'auth') await clearRole('client'); return null; }
    await keepToken('client', a.data.token, a.data.refresh_token); return a.data.token;
  }
};
const keeping = saved.wrap(fetch) as typeof fetch;
const raw = createApi(apiBase, apiBuild, store, ((url: string, init: RequestInit) => (look ? fetch(url, init) : keeping(url, init))) as never, attest);
/** The token a file is sent with (src/uploads.ts). */
export const tokenFor = async (who: Role): Promise<string | null> => (look ? null : raw.token(who));
/** The sign-in a voice clip goes with: any of this phone's that may speak. */
export async function voiceToken(): Promise<string | null> {
  const roles = await getRoles();
  for (const r of ['staff', 'crew', 'fleet', 'client'] as const) if (roles.includes(r)) { const t = await tokenFor(r); if (t && !t.startsWith('cgd_')) return t; }   // a reviewer's made-up company has no voice of its own
  return null;
}
const pushRole = async (): Promise<'client' | 'crew'> => ((await getRoles()).includes('crew') ? 'crew' : 'client');
const listeners = new Set<(method: string, path: string) => void>();
/** Told after a call that reached the site and was accepted (the widget and card follow a crew's job this way, src/glance.ts). */
export const onWrite = (l: (method: string, path: string) => void): void => { listeners.add(l); };
const call: typeof raw.call = async (who, method, path, body, key) => {
  // 'offline', so a step of this phone's own work that waits for its turn is kept, not dropped
  if (look && method === 'POST') return { ok: false, code: 'offline', error: LOOKING } as never;
  const r = await raw.call(who, method, path, body, key);
  if (r.ok && method === 'POST') listeners.forEach((l) => l(method, path));
  return r as never;
};
/** The phone alert calls take no role here: a crew sign-in picks the crew route, anything else the client route. */
export const api = {
  ...raw, call,
  pushRegister: async (token: string, platform: 'ios' | 'android', device: string) => raw.pushRegister(await pushRole(), token, platform, device),
  pushRemove: async (token: string | null) => raw.pushRemove(await pushRole(), token),
  pushTest: async () => raw.pushTest(await pushRole())
};
export const platform: 'ios' | 'android' = Platform.OS === 'android' ? 'android' : 'ios';

/** Face ID or fingerprint unlock, when the person turned it on in Settings. */
export const biometricOn = async () => (await get(K.lock)) === '1';
export async function setBiometric(on: boolean): Promise<boolean> {
  if (on) {
    const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    if (!ok) return false;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on unlock for CleanGuys' });
    if (!r.success) return false;
  }
  await put(K.lock, on ? '1' : '0');
  return true;
}
export async function unlock(): Promise<boolean> {
  if (!(await biometricOn())) return true;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock CleanGuys', fallbackLabel: 'Use passcode' });
  return r.success;
}

/** Extra role names the shell shows portals for (a staff sign-in lists its functions: admin, sales, dispatch, finance). */
export async function getFunctions(): Promise<string[]> { return ((await get(K.fns)) ?? '').split(',').filter(Boolean); }
export const saveFunctions = (list: string[]) => put(K.fns, list.length ? list.join(',') : null);
