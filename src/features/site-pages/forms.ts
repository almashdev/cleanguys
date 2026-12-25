// What the app may send to the public form routes (/public/contact, /quote, /apply, /partner-request): read and cap
// every field once, in one place, before it reaches the function the website form calls. Pure code.
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const slugs = (v: unknown) => (Array.isArray(v) ? v.map(String).filter((x) => /^[a-z0-9-]{2,60}$/.test(x)).slice(0, 40) : []);
/** The tracked link's tags (source, medium, campaign only), as the website's application form passes them. */
const utmOf = (v: unknown): Record<string, string> => {
  const o = obj(v); const out: Record<string, string> = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) if (typeof o[k] === 'string') out[k] = (o[k] as string).slice(0, 80);
  return out;
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HOST = /^[a-z0-9.-]{3,253}$/;

type Fail = { ok: false; message: string };
export type PublicForm =
  | { kind: 'contact'; company_website: string; fields: { name: string; email: string; phone: string; message: string } }
  | { kind: 'quote'; company_website: string; fields: { name: string; email: string; phone: string; message: string; service: string; services: string[]; details: unknown; access_notes: string; property_type: string; address: string; city: string; postal: string; preferred_date: string; ref: string; friend: string; consent_marketing: boolean } }
  | { kind: 'apply'; company_website: string; fields: { company: string; contact: string; email: string; phone: string; services: string[]; areas: string[]; years: string; crew_size: string; about: string; from: string; referrer: string; utm: Record<string, string> } }
  | { kind: 'partner'; company_website: string; host: string; fields: { service: string; name: string; email: string; phone: string; address: string; city: string; postal: string; preferred_date: string; notes: string } };

export function readPublicForm(path: string, body: unknown): { ok: true; v: PublicForm } | Fail {
  const o = obj(body); const hp = s(o.company_website, 200);
  const email = s(o.email, 200); const phone = s(o.phone, 40);
  switch (path) {
    case '/public/contact': {
      const message = s(o.message, 2000);
      if (!email && !phone) return { ok: false, message: 'Add a phone number or an email address.' };
      if (message.length < 5) return { ok: false, message: 'Write your message.' };
      return { ok: true, v: { kind: 'contact', company_website: hp, fields: { name: s(o.name, 120), email, phone, message } } };
    }
    case '/public/quote': {
      const name = s(o.name, 120); const date = s(o.preferred_date, 10);
      // several services, or the one service an older app sends
      const services = (Array.isArray(o.services) && o.services.length ? o.services.slice(0, 30) : [o.service]).map((x) => s(x, 60));
      const service = services[0] ?? '';
      if (name.length < 2) return { ok: false, message: 'Add your name.' };
      if (!email && !phone) return { ok: false, message: 'Add a phone number or an email address.' };
      if (!services.every((x) => /^[a-z0-9-]{2,60}$/.test(x))) return { ok: false, message: 'Choose the service you need.' };
      if (date && !DAY.test(date)) return { ok: false, message: 'Choose a day.' };
      return { ok: true, v: { kind: 'quote', company_website: hp, fields: { name, email, phone, message: s(o.message, 2000), service, services, details: (o.details ?? null) as unknown, access_notes: s(o.access_notes, 500), ref: s(o.ref, 12), friend: s(o.friend, 8), property_type: ['townhouse', 'condo', 'commercial'].includes(String(o.property_type)) ? String(o.property_type) : 'house', address: s(o.address, 200), city: s(o.city, 80), postal: s(o.postal, 10), preferred_date: date, consent_marketing: o.consent_marketing === true } } };
    }
    case '/public/apply': {
      const company = s(o.company, 120); const contact = s(o.contact, 120);
      if (!company || !contact) return { ok: false, message: 'Add your company name and your name.' };
      if (!email || !phone) return { ok: false, message: 'Add your email address and phone number.' };
      return { ok: true, v: { kind: 'apply', company_website: hp, fields: { company, contact, email, phone, services: slugs(o.services), areas: slugs(o.areas), years: s(o.years, 3), crew_size: s(o.crew_size, 4), about: s(o.about, 1000), from: s(o.from, 40), referrer: s(o.referrer, 300), utm: utmOf(o.utm) } } };
    }
    case '/public/partner-request': {
      const host = s(o.host, 253); const service = s(o.service, 60); const name = s(o.name, 120); const date = s(o.preferred_date, 10); const address = s(o.address, 200);
      if (!HOST.test(host)) return { ok: false, message: 'This form is not available here.' };
      if (!service) return { ok: false, message: 'Choose a service.' };
      if (!name || !email) return { ok: false, message: 'Add your name and your email address.' };
      if (!address) return { ok: false, message: 'Add the property address.' };
      if (date && !DAY.test(date)) return { ok: false, message: 'Choose a day.' };
      return { ok: true, v: { kind: 'partner', company_website: hp, host, fields: { service, name, email, phone, address, city: s(o.city, 80), postal: s(o.postal, 10), preferred_date: date, notes: s(o.notes, 2000) } } };
    }
  }
  return { ok: false, message: 'Not found.' };
}
