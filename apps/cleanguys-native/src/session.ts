import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { createApi, type Tokens, type TokenStore } from './api';

// Tokens live in the Keychain or Keystore only (never AsyncStorage), readable only while the phone is unlocked, on this
// phone only. A person is a client or a crew member, never both on one phone: `role` says which.
const K = { client: 'cleanguys.client', refresh: 'cleanguys.refresh', crew: 'cleanguys.crew', role: 'cleanguys.role', lock: 'cleanguys.biometric' };
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export type Role = 'client' | 'crew';
const get = (k: string) => SecureStore.getItemAsync(k, opts);
const put = (k: string, v: string | null) => (v ? SecureStore.setItemAsync(k, v, opts) : SecureStore.deleteItemAsync(k, opts));

export const getRole = async (): Promise<Role | null> => { const r = await get(K.role); return r === 'client' || r === 'crew' ? r : null; };
export async function saveClient(t: Tokens): Promise<void> { await put(K.client, t.token); await put(K.refresh, t.refresh_token); await put(K.crew, null); await put(K.role, 'client'); }
export async function saveCrew(token: string): Promise<void> { await put(K.crew, token); await put(K.client, null); await put(K.refresh, null); await put(K.role, 'crew'); }
export async function clearAll(): Promise<void> { await Promise.all([K.client, K.refresh, K.crew, K.role].map((k) => put(k, null))); }

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const base = extra.apiBase ?? 'https://cleanguys.ca/api/m/v1';
const build = extra.build ?? 1;
const store: TokenStore = {
  get: (who) => get(who === 'client' ? K.client : K.crew),
  async refresh() {
    const r = await get(K.refresh); if (!r) return null;
    const a = await createApi(base, build, { get: async () => null, refresh: async () => null }).refresh(r);
    if (!a.ok) { await clearAll(); return null; }
    await saveClient(a.data); return a.data.token;
  }
};
const raw = createApi(base, build, store);
/** The phone alert calls take no role here: the role this phone signed in as picks the client or the crew route. */
export const api = {
  ...raw,
  pushRegister: async (token: string, platform: 'ios' | 'android', device: string) => raw.pushRegister((await getRole()) ?? 'client', token, platform, device),
  pushRemove: async (token: string | null) => raw.pushRemove((await getRole()) ?? 'client', token),
  pushTest: async () => raw.pushTest((await getRole()) ?? 'client')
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
