// What the native app sends to the crew routes, read into the exact values the database functions take. Pure code (no
// server import) so it runs in unit tests. Every reader bounds length and shape; the database still checks every rule.
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const slugs = (v: unknown) => (Array.isArray(v) ? v.map(String).filter((x) => /^[a-z0-9-]{2,60}$/.test(x)).slice(0, 80) : []);

/** The biggest file the app may send as base64 inside a JSON body (about 3 MB of bytes; the host caps a request near 4.5 MB). */
export const MAX_BASE64 = 4_200_000;
/** A base64 string to bytes, or null when it is empty, too big or not base64. */
export function readBytes(v: unknown): Uint8Array | null {
  if (typeof v !== 'string' || v.length === 0 || v.length > MAX_BASE64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(v)) return null;
  return new Uint8Array(Buffer.from(v, 'base64'));
}

export const readProfile = (b: unknown) => {
  const o = obj(b);
  return { legal_name: s(o.legal_name, 160), contact_name: s(o.contact_name, 120), business_number: s(o.business_number, 20), phone: s(o.phone, 40), address: s(o.address, 200),
    city: s(o.city, 80), postal: s(o.postal, 10), services: slugs(o.services), areas: slugs(o.areas) };
};
export const readDocument = (b: unknown): { kind: 'insurance' | 'wsib'; expires_on: string; bytes: Uint8Array } | { error: string } => {
  const o = obj(b);
  const kind = o.kind === 'insurance' || o.kind === 'wsib' ? o.kind : null;
  if (!kind) return { error: 'Choose which proof this is.' };
  const expires_on = s(o.expires_on, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expires_on)) return { error: 'Write the day it expires, like 2027-03-31.' };
  const bytes = readBytes(o.data);
  return bytes ? { kind, expires_on, bytes } : { error: 'Choose a smaller file. Over 3 MB: take a photo of the page instead.' };
};
/** The same proof when its file went ahead by itself: named by its upload id. Null for an app that sends the file along. */
export const readSentDocument = (b: unknown): { kind: 'insurance' | 'wsib'; expires_on: string; upload: string } | null => {
  const o = obj(b); const expires_on = s(o.expires_on, 10);
  return (o.kind === 'insurance' || o.kind === 'wsib') && typeof o.upload === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(expires_on) ? { kind: o.kind, expires_on, upload: o.upload } : null;
};
export const readBank = (b: unknown) => { const o = obj(b); return { holder: s(o.holder, 120), institution_no: s(o.institution_no, 3), transit_no: s(o.transit_no, 5), account_no: s(o.account_no, 30) }; };
export const readTicked = (b: unknown): string[] => (Array.isArray(obj(b).ticked) ? (obj(b).ticked as unknown[]).map(String).filter((x) => /^\d{1,3}$/.test(x)).slice(0, 200) : []);
export const readNote = (b: unknown) => s(obj(b).body, 2000);
export const readIssue = (b: unknown) => { const o = obj(b); return { kind: s(o.kind, 20), body: s(o.body, 2000) }; };
export const readPhoto = (b: unknown): { kind: 'before' | 'after'; bytes: Uint8Array } | { error: string } => {
  const o = obj(b);
  const kind = o.kind === 'before' || o.kind === 'after' ? o.kind : null;
  if (!kind) return { error: 'Choose before or after.' };
  const bytes = readBytes(o.data);
  return bytes ? { kind, bytes } : { error: 'That photo could not be read. Take it again.' };
};
export const readReply = (b: unknown): { accept: boolean; reason: string } | null => {
  const o = obj(b);
  return o.answer === 'accept' || o.answer === 'decline' ? { accept: o.answer === 'accept', reason: s(o.reason, 300) } : null;
};
export const readHours = (b: unknown) => {
  const o = obj(b); const h = obj(o.hours);
  const out: Record<string, [string, string] | null> = {};
  for (let d = 0; d < 7; d++) {
    const v = h[String(d)];
    out[String(d)] = Array.isArray(v) && /^\d{2}:\d{2}$/.test(String(v[0])) && /^\d{2}:\d{2}$/.test(String(v[1])) ? [String(v[0]), String(v[1])] : null;
  }
  return { hours: out, teams: s(typeof o.teams === 'number' ? String(o.teams) : o.teams, 2) };
};
export const readTimeOff = (b: unknown): { action: 'remove'; id: string } | { action: 'add'; from: string; to: string; reason: string } | null => {
  const o = obj(b);
  if (o.action === 'remove') { const id = s(o.id, 40); return /^[0-9a-f-]{36}$/.test(id) ? { action: 'remove', id } : null; }
  const from = s(o.from, 10); const to = s(o.to, 10) || from;
  return /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) ? { action: 'add', from, to, reason: s(o.reason, 200) } : null;
};
export const readSite = (b: unknown) => {
  const o = obj(b);
  const prices = (Array.isArray(o.prices) ? o.prices : []).slice(0, 80).map((p) => ({ service: s(obj(p).service, 60), from: s(obj(p).from, 12) }));
  return { brand_name: s(o.brand_name, 60), slug: s(o.slug, 40).toLowerCase(), tagline: s(o.tagline, 120), about: s(o.about, 1500), color: s(o.color, 7).toLowerCase(), phone: s(o.phone, 40), email: s(o.email, 200), prices, logo: o.logo ? readBytes(o.logo) : null };
};
export const readQuote = (b: unknown) => {
  const o = obj(b);
  const lines = (Array.isArray(o.lines) ? o.lines : []).slice(0, 12).map((l) => ({ label: s(obj(l).label, 120), quantity: s(obj(l).quantity, 10) || '1', unit: s(obj(l).unit, 12) })).filter((l) => l.label || l.unit);
  return { lines, note: s(o.note, 1000) };
};
export const readLive = (b: unknown): boolean | null => (obj(b).live === true ? true : obj(b).live === false ? false : null);
export const readDomain = (b: unknown) => s(obj(b).domain, 200);
/** The private file key a photo or document is read by: the same shape the site's file route accepts. */
export const readFileKey = (v: string | null): string | null => (v && /^(sub-docs|job-photos|site-logos)\/[a-z0-9/-]+\.(jpg|png|pdf)$/.test(v) && v.length <= 200 ? v : null);
