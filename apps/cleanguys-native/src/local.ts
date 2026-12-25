import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { sentBy } from './api/client';

// Small things this phone keeps for the site-wide widgets (the website keeps them in localStorage): the cookie choice, the
// visitor id and the live chat's conversation token. Sign-in tokens are session.ts's job and never live here.
const K = { cookies: 'cleanguys.cookies', vid: 'cleanguys.vid', chat: 'cleanguys.chat', sent: 'cleanguys.sent-by' };
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const get = (k: string) => SecureStore.getItemAsync(k, opts).catch(() => null);
const put = (k: string, v: string | null) => (v ? SecureStore.setItemAsync(k, v, opts) : SecureStore.deleteItemAsync(k, opts)).catch(() => undefined);

/** This phone's visitor id: random, made once, tied to no name until a form is sent. */
export async function visitorId(): Promise<string> { let v = await get(K.vid); if (!v) { v = randomUUID(); await put(K.vid, v); } return v; }

export type CookieChoice = 'analytics' | 'essential';
export async function cookieChoice(): Promise<CookieChoice | null> { const c = await get(K.cookies); return c === 'analytics' || c === 'essential' ? c : null; }
export const keepCookieChoice = (c: CookieChoice) => put(K.cookies, c);

export const chatToken = () => get(K.chat);
export const keepChatToken = (t: string | null) => put(K.chat, t);

/** Who sent this client, kept from the link that opened the app until a quote request goes out (the website keeps it for the visit). */
export async function keptSentBy(): Promise<{ ref?: string; friend?: string }> { return sentBy(await get(K.sent)); }
export const keepSentBy = (s: { ref?: string; friend?: string } | null) => put(K.sent, s && (s.ref || s.friend) ? `?${s.ref ? `ref=${s.ref}` : ''}${s.friend ? `&friend=${s.friend}` : ''}` : null);
