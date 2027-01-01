import 'server-only';
import { randomUUID } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { env } from '@/lib/env';

// Which device a client or a crew signs in from (0226): a random value this browser keeps, and a few words for the email about a
// new one. The database keeps a hash of it. It opens nothing: a sign-in works the same without it.
export interface Device { device: string; label: string }
const COOKIE = 'cg_device';

/** "Chrome on Windows", from the browser's own words; empty when they say nothing we know. */
export function deviceLabel(ua: string): string {
  const os = /iPhone|iPad/.test(ua) ? 'an iPhone or iPad' : /Android/.test(ua) ? 'an Android phone' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'a Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const app = /Edg\//.test(ua) ? 'Edge' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return app && os ? `${app} on ${os}` : app || os;
}
/** This browser. Kept for a year from the last sign-in. A browser that cannot be read counts as unknown: the sign-in goes on. */
export async function thisDevice(): Promise<Device> {
  try {
    const jar = await cookies();
    const had = jar.get(COOKIE)?.value ?? '';
    const device = /^[0-9a-f-]{36}$/.test(had) ? had : randomUUID();
    jar.set(COOKIE, device, { httpOnly: true, sameSite: 'lax', secure: env.secureCookies, path: '/', maxAge: 365 * 86400 });
    return { device, label: deviceLabel((await headers()).get('user-agent') ?? '') };
  } catch { return { device: '', label: '' }; }
}
/** The phone app: the value it keeps on the phone. An older app sends none. */
export const appDevice = (v: unknown): Device => ({ device: typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v) ? v : '', label: 'the CleanGuys app on a phone' });
