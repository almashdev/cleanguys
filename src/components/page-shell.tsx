import type { SiteSeo, Trail } from '@almash/kit/seo';
import { Crumbs } from './crumbs';

/** The frame of a simple text page: breadcrumbs, one h1, an intro, then the content. The page is as wide as every other page, so its left edge is in the same place; the text keeps a readable line. */
export function PageShell({ title, intro, trail, path, children, seo }: { title: string; intro?: string; trail: Trail; path: string; children: React.ReactNode; seo?: SiteSeo }) {
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><div className="max-w-4xl">
          <Crumbs trail={trail} path={path} site={seo} />
          <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl md:text-6xl">{title}</h1>
          {intro ? <p className="mt-6 text-xl text-muted-foreground md:text-2xl">{intro}</p> : null}
        </div></div>
      </section>
      <section className="bg-background py-12 md:py-16"><div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><div className="max-w-4xl">{children}</div></div></section>
    </>
  );
}
