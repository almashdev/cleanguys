import Link from 'next/link';
import { breadcrumbs, type SiteSeo, type Trail } from '@almash/kit/seo';
import { SITE } from '@/lib/site';
import { JsonLd } from './json-ld';

/** Breadcrumbs: the visible trail and its BreadcrumbList structured data. The last item is the current page. */
export function Crumbs({ trail, path, tone = 'light', site = SITE }: { trail: Trail; path: string; tone?: 'light' | 'dark'; site?: SiteSeo }) {
  const full: Trail = [['Home', '/'], ...trail];
  return (
    <>
      <nav aria-label="Breadcrumb" className={`text-sm ${tone === 'dark' ? 'text-background/80' : 'text-muted-foreground'}`}>
        <ol className="flex flex-wrap items-center gap-x-2">
          {full.map(([name, href], i) => (
            <li key={name} className="flex items-center gap-2">
              {i > 0 ? <span aria-hidden="true">/</span> : null}
              {href && i < full.length - 1 ? <Link href={href} className="inline-flex min-h-11 items-center underline underline-offset-2">{name}</Link> : <span aria-current="page">{name}</span>}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd nodes={[breadcrumbs(site, full, path)]} />
    </>
  );
}
