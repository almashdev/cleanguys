import '@almash/kit/plans/plans.css';
import Image from 'next/image';
import Link from 'next/link';
import { PlanBadge } from '@almash/kit/plans';
import { env } from '@/lib/env';
import { phoneDisplay } from '@/server/facts';
import type { PartnerSite } from '@/server/partner';

// The frame of a partner site: the company's name and logo, its colour, its phone and email. A free site has one line more, at its foot (0131).
export function PartnerChrome({ site, children }: { site: PartnerSite | null; children: React.ReactNode }) {
  const style = site ? ({ '--primary': site.color, '--primary-foreground': '#ffffff', '--ring': site.color } as React.CSSProperties) : undefined;
  return (
    <div style={style} className="flex min-h-screen flex-col bg-background text-foreground">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[100] focus:rounded focus:bg-background focus:px-3 focus:py-2">Skip to the content</a>
      {site ? (
        <header className="border-b border-border bg-background">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="flex min-h-11 items-center gap-3 font-heading text-2xl font-bold" style={{ color: site.color }}>
              {site.logo_key ? <Image src="/api/wl/logo" alt="" width={40} height={40} unoptimized priority className="h-10 w-10 rounded object-contain" /> : null}{site.brand_name}
            </Link>
            <nav aria-label="Main" className="flex flex-wrap items-center gap-2 text-base font-semibold">
              <Link href="/#services" className="inline-flex min-h-11 items-center px-2">Services</Link>
              {site.phone ? <a href={`tel:${site.phone}`} className="inline-flex min-h-11 items-center px-2">{phoneDisplay(site.phone)}</a> : null}
              <Link href="/quote" className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-primary-foreground">Get a free quote</Link>
            </nav>
          </div>
        </header>) : null}
      <main id="main" className="flex-1">{children}</main>
      {site ? (
        <footer className="border-t border-border bg-secondary">
          <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-4 px-4 py-8 text-sm text-muted-foreground">
            <p>{site.brand_name}{site.areas.length ? `, serving ${site.areas.slice(0, 6).join(', ')}${site.areas.length > 6 ? ' and nearby' : ''}` : ''}.</p>
            <ul className="flex flex-wrap gap-4">
              {site.email ? <li><a className="underline" href={`mailto:${site.email}`}>{site.email}</a></li> : null}
              <li><Link className="underline" href="/privacy">Privacy</Link></li>
            </ul>
            {/* followed to CleanGuys' own site, with the site's name so its visitors are counted */}
            {site.badge ? <div className="w-full"><PlanBadge show brand="CleanGuys" href={`${env.siteOrigin}/become-a-subcontractor?utm_source=partner_site&utm_medium=badge&utm_campaign=${site.slug}`} /></div> : null}
          </div>
        </footer>) : null}
    </div>
  );
}
