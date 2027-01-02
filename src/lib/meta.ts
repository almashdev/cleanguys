import type { Metadata } from 'next';
import { pageMeta as kitMeta, type MetaInput, type SiteSeo } from '@almash/kit/seo';
import { safeNext } from '@almash/kit/security';

/** Page metadata from the kit, typed for Next. Every page uses this, so titles, canonicals and share tags agree. */
export function pageMeta(site: SiteSeo, o: MetaInput): Metadata {
  // a title the brand name would push past 60 characters is said without it
  const m = kitMeta(site, { ...o, rawTitle: o.rawTitle ?? (o.title.length >= 20 && o.title.length + (site.titleSuffix?.length ?? 0) > 60) });
  return { title: { absolute: m.title }, description: m.description, alternates: m.alternates ? { canonical: m.alternates.canonical } : undefined, robots: m.robots, openGraph: m.openGraph as Metadata['openGraph'], twitter: m.twitter as Metadata['twitter'] };
}
export const safeNextPath = (next: string | null | undefined, fallback: string): string => safeNext(next, fallback);
