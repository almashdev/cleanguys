import type { Metadata } from 'next';
import { pageMeta as kitMeta, type MetaInput, type SiteSeo } from '@almash/kit/seo';
import { safeNext } from '@almash/kit/security';

/** Page metadata from the kit, typed for Next. Every page uses this, so titles, canonicals and share tags agree. */
export function pageMeta(site: SiteSeo, o: MetaInput): Metadata {
  const m = kitMeta(site, o);
  return { title: { absolute: m.title }, description: m.description, alternates: m.alternates ? { canonical: m.alternates.canonical } : undefined, robots: m.robots, openGraph: m.openGraph as Metadata['openGraph'], twitter: m.twitter as Metadata['twitter'] };
}
export const safeNextPath = (next: string | null | undefined, fallback: string): string => safeNext(next, fallback);
