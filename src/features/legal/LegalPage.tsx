import { render } from '@almash/kit/guides';
import { PageShell } from '@/components/page-shell';
import { server } from '@/lib/db';

interface Legal { slug: string; version: number; title: string; body_md: string; effective_on: string; approved: boolean }
/** A legal text from the database (app.legal_text): the approved version, or the newest draft until one is approved. */
export async function LegalPage({ slug, path, label }: { slug: 'privacy' | 'terms'; path: string; label: string }) {
  const t = await server<Legal>('legal_current', { slug });
  const html = render(t.body_md, { idPrefix: slug }).html;
  return (
    <PageShell title={t.title} intro={`Effective ${new Date(`${t.effective_on}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })}. Version ${t.version}.`} trail={[[label]]} path={path}>
      <div className="legal-text space-y-4 text-lg leading-relaxed text-muted-foreground [&_h2]:mt-10 [&_h2]:font-heading [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-foreground [&_li]:ml-6 [&_li]:list-disc [&_strong]:text-foreground" dangerouslySetInnerHTML={{ __html: html }} />
    </PageShell>
  );
}
