import { browseWords, matching, type BrandChat, type Faq } from '@almash/kit/chat';
import { CARE_FAQ, HOME_FAQ, MORE_FAQ } from '@/lib/faq';
import { QUOTE_SERVICES } from '@/lib/quote-options';
import { services as SERVICE_PAGES } from '@/lib/services';
import { HOLD } from './topics';

// The live chat assistant of CleanGuys (kit chat, from CarmaCars). It answers from the site's own facts and FAQ and never
// quotes a price: a quote is written by staff. Everything it may state is in `facts`; anything else goes to a person.
export interface ChatFacts { phone: string; email: string; hours: string }
export interface ChatDeps { facts: ChatFacts; lead(p: { name: string; email: string; phone: string; message: string; service: string }): Promise<{ ok: boolean; reference?: string; message?: string }> }

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3);
export function faqsFrom(rows: ReadonlyArray<{ question: string; answer: string }>): Faq[] {
  return rows.map((r) => {
    const w = words(r.question).filter((x) => !['does', 'what', 'cleanguys', 'work', 'have'].includes(x));
    return { topic: r.question, test: new RegExp(w.length ? `\\b(${w.slice(0, 4).join('|')})` : '^$', 'i'), reply: () => r.answer };
  });
}

// Everyday words for a service, beside its own name.
const ALSO: Record<string, string> = {
  'window-cleaning': 'glass', 'gutter-cleaning': 'eavestrough eavestroughs eaves downspout', 'pressure-washing': 'power siding deck patio', 'driveway-sealing': 'asphalt sealcoating',
  landscaping: 'lawn grass mow mowed mowing garden yard hedge', 'snow-removal': 'plow plowing shovel shovelling ice salt salting', 'junk-removal': 'garbage trash haul', 'leaf-cleanup': 'leaf rake raking', 'spring-cleanup': 'yard'
};
export function cleanguysChat(d: ChatDeps): BrandChat {
  const serviceNames = QUOTE_SERVICES.map((s) => s.name).join(', ');
  return {
    brand: 'CleanGuys',
    about: 'the assistant in the live chat of cleanguys.ca, an exterior property maintenance company for homes and businesses in Toronto and the Greater Toronto Area.',
    facts: () => [
      `Services: ${serviceNames}.`,
      `Quotes are free, written by our team and sent within one business day. A quote request is not a booking. You never state a price.`,
      `Phone ${d.facts.phone}. Email ${d.facts.email}. Hours: ${d.facts.hours}.`,
      ...HOME_FAQ.map((f) => `Q: ${f.question} A: ${f.answer}`),
      ...[...CARE_FAQ, ...MORE_FAQ].map((f) => `Q: ${f.question} A: ${f.answer}`)
    ].join('\n'),
    allowed: () => ({ cents: [], percents: [] }),
    neverSay: ['a price', 'a discount', 'a booked date'],
    // Instant reply (REQ-103): a damage or payment question reads a fixed answer at once, then a person replies.
    hold: HOLD,
    faqs: faqsFrom([...HOME_FAQ, ...MORE_FAQ]),
    // the services as cards (REQ-136). No price: a quote is written by staff.
    async items({ text, passed }) {
      const words = browseWords(text);
      if (!words) return null;
      const cards = (words.length ? matching(SERVICE_PAGES, words, (s) => `${s.name} ${s.shortName} ${ALSO[s.slug] ?? ''}`) : SERVICE_PAGES)
        .map((s) => ({ id: s.slug, name: s.name, meta: s.description, href: `/services/${s.slug}`, photo: s.heroImage }));
      const left = cards.filter((c) => !passed.includes(c.id));
      return cards.length ? { cards: left.length ? left : cards, reply: 'We do these. Ask about one and we send a free quote.' } : null;
    },
    tools: {
      list_services: { description: 'Lists the services CleanGuys offers. No args.', run: async () => ({ ok: true, note: `Services: ${serviceNames}.` }) }
    },
    async lead(a) {
      const name = String(a.name ?? ''), email = String(a.email ?? ''), phone = String(a.phone ?? ''), message = String(a.message ?? a.note ?? '');
      if (!name || (!email && !phone)) return { ok: false, missing: 'name and an email or phone' };
      const service = QUOTE_SERVICES.find((s) => message.toLowerCase().includes(s.name.toLowerCase()))?.slug ?? '';
      const r = await d.lead({ name, email, phone, message: message || 'Started in live chat', service });
      return r.ok ? { ok: true, reference: r.reference ?? 'your request' } : { ok: false, missing: r.message ?? 'a valid email or phone' };
    },
    leadThanks: (name, ref) => `Thanks${name ? `, ${name}` : ''}. We saved your request (${ref}) and will reply within one business day.`
  };
}
