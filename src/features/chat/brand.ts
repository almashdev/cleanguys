import { browseWords, matching, type BrandChat, type Faq } from '@almash/kit/chat';
import { CARE_FAQ, HOME_FAQ, MORE_FAQ } from '@/lib/faq';
import { QUOTE_SERVICES } from '@/lib/quote-options';
import { services as SERVICE_PAGES } from '@/lib/services';
import { HOLD } from './topics';

// The live chat assistant of CleanGuys (kit chat, from CarmaCars). It answers from the site's own facts and FAQ and never
// quotes a price: a quote is written by staff. Everything it may state is in `facts`; anything else goes to a person.
export interface ChatFacts { phone: string; email: string; hours: string }
export interface ChatDeps { facts: ChatFacts; /** What our people tell clients and an Admin allowed on the site (Agents, What we tell customers). */ known?: BrandChat['known']; lead(p: { name: string; email: string; phone: string; message: string; service: string }): Promise<{ ok: boolean; reference?: string; message?: string }> }

// The visitor's words for the entries of the site's FAQ (src/lib/faq.ts), by the question they answer. One shared word ("your") once
// answered a question about being home with the area we cover, so an entry names its own words; the website's AI and the agents take the rest.
const ASKED: Array<[question: string, test: RegExp]> = [
  ['What areas does CleanGuys serve?', /\b(what|which) (areas?|cit(y|ies)|neighbou?rhoods?|towns?)\b|\bwhere do you (work|go|serve|operate)\b|\bservice area\b|\bdo you (serve|cover|come to|work in)\b/],
  ['What exterior property services does CleanGuys offer?', /\b(what|which) (?:\w+ )?(?:\w+ )?(?:\w+ )?services\b|\bwhat (do|can) you (do|offer|clean)\b/],
  ['Is CleanGuys insured?', /\b(insured|insurance|wsib)\b/],
  ['How do I get a free estimate from CleanGuys?', /\bhow (do|can|would) i (get|ask for|request) (an?|my|the) (free )?(quote|estimate)\b/],
  ['Does CleanGuys serve commercial properties?', /\b(commercial|offices?|restaurants?|retail|plaza|warehouses?)\b/],
  ['How does a quote request work?', /\bhow (does|do) (a |the |your )?(quotes?|estimates?)( requests?)? work\b/],
  ['Can I ask for several services at once?', /\b(several|multiple|more than one|two|three|many) services\b/],
  ['Can I send photos?', /\b(send|add|attach|upload|share) (you )?(some |a |my )?(photos?|pictures?)\b/],
  ['Is a quote request a booking?', /\b(quote|estimate|request) a booking\b|\bno obligation\b|\bobligat\w+\b/],
  ['What if my address is outside your area?', /\b(outside|out of|not in) (of )?(your|the) (service )?area\b/],
  ['Can I check on my request?', /\b(check|track|follow|see)\b.{0,20}\brequest\b/],
  ['How do I book my quote?', /\bhow (do|can) i (book|accept|confirm) (my|a|the) (quote|estimate|job)\b/],
  ['Do I pay a deposit?', /\b(do i|do you|is there|need|require|want|how (big|much))\b.*\bdeposits?\b|\bhow do deposits? work\b/],
  ['Can I change the date or cancel?', /\b(can|could|how do|may) i (cancel|reschedule|change the date|move the date)\b|\bcancellation\b/],
  ['Is paying online safe?', /\b(pay|paying|payments?|card)\b.{0,30}\b(safe|secure)\b|\b(safe|secure) to pay\b/]
];
export const chatFaqs = (): Faq[] => [...HOME_FAQ, ...MORE_FAQ].flatMap((q) => ASKED.filter(([question]) => question === q.question).map(([topic, test]) => ({ topic, test, reply: () => q.answer })));

// Everyday words for a service, beside its own name.
const ALSO: Record<string, string> = {
  'window-cleaning': 'glass', 'gutter-cleaning': 'eavestrough eavestroughs eaves downspout', 'pressure-washing': 'power siding deck patio', 'driveway-sealing': 'asphalt sealcoating',
  landscaping: 'lawn grass mow mowed mowing garden yard hedge', 'snow-removal': 'plow plowing shovel shovelling ice salt salting', 'junk-removal': 'garbage trash haul', 'leaf-cleanup': 'leaf rake raking', 'spring-cleanup': 'yard'
};
export function cleanguysChat(d: ChatDeps): BrandChat {
  const serviceNames = QUOTE_SERVICES.map((s) => s.name).join(', ');
  return {
    brand: 'CleanGuys',
    known: d.known ?? [],
    about: 'the assistant in the live chat of cleanguys.ca, an exterior property maintenance company for homes and businesses in Toronto and the Greater Toronto Area.',
    facts: () => [
      `Services: ${serviceNames}.`,
      `Some services show a price and Book it on our Services page: the visitor answers the questions on the quote form, sees the set price and picks a day and signs. Every other quote is free, written by our team and sent within one business day. A quote request is not a booking. You never state a price.`,
      `Phone ${d.facts.phone}. Email ${d.facts.email}. Hours: ${d.facts.hours}.`,
      ...HOME_FAQ.map((f) => `Q: ${f.question} A: ${f.answer}`),
      ...[...CARE_FAQ, ...MORE_FAQ].map((f) => `Q: ${f.question} A: ${f.answer}`)
    ].join('\n'),
    allowed: () => ({ cents: [], percents: [] }),
    neverSay: ['a price', 'a discount', 'a booked date'],
    // Instant reply (REQ-103): a damage or payment question reads a fixed answer at once, then a person replies.
    hold: HOLD,
    faqs: chatFaqs(),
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
