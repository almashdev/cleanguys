import { llmsTxt } from '@almash/kit/seo';
import { answerLinks } from '@almash/kit/answers';
import { ANSWERS } from '@/lib/answers';
import { HOME_FAQ } from '@/lib/faq';
import { locations } from '@/lib/locations';
import { PAGES } from '@/lib/pages';
import { services } from '@/lib/services';
import { env } from '@/lib/env';
import { facts, phoneDisplay } from '@/server/facts';

export const dynamic = 'force-dynamic';
// The site in plain text for AI assistants, built from the same facts and page list as the site itself.
export async function GET() {
  const f = await facts();
  return new Response(llmsTxt({
    name: f.business_name, url: env.siteOrigin, tagline: f.tagline, summary: PAGES.home.description, phone: phoneDisplay(f.support_phone), email: f.support_email, hours: f.hours_line,
    serviceArea: `Toronto and the Greater Toronto Area: ${locations.map((l) => l.city).join(', ')}`,
    sections: [
      answerLinks(ANSWERS),
      { title: 'Services', links: services.map((s) => ({ name: s.name, path: `/services/${s.slug}`, note: s.description })) },
      { title: 'Areas', links: locations.map((l) => ({ name: `Exterior services in ${l.city}`, path: `/locations/${l.slug}` })) },
      { title: 'Company', links: [PAGES.about, PAGES.commercial, PAGES.quote, PAGES.contact, PAGES.faq, PAGES.careers].map((p) => ({ name: p.label, path: p.path, note: p.description })) }
    ],
    faq: [...HOME_FAQ]
  }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
