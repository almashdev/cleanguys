// Proof that a company controls its own domain (0131): a TXT record at _cleanguys.<domain> holds the company's own token. Where the
// name points proves nothing (every company's domain points at the same server), but it must point there to work: a CNAME to
// sites.<root>, or for a bare domain (no CNAME allowed at the apex) the same server addresses. Lookups are passed in so a test
// never touches the network.
export interface DnsLookup { cname(host: string): Promise<string[]>; a(host: string): Promise<string[]>; aaaa(host: string): Promise<string[]>; txt(host: string): Promise<string[][]> }
export const TXT_PREFIX = '_cleanguys.';

/** ok, or the record that is missing: the TXT record (txt) or the one that points the name at us (point). */
export async function checkOwnDomain(domain: string, target: string, token: string, dns: DnsLookup): Promise<'ok' | 'txt' | 'point'> {
  // a long TXT value can come in pieces
  const seen = token.length > 20 && (await dns.txt(`${TXT_PREFIX}${clean(domain)}`)).some((parts) => parts.join('').trim() === token);
  if (!seen) return 'txt';
  return (await checkDomainRecord(domain, target, dns)) ? 'ok' : 'point';
}
const clean = (h: string) => h.toLowerCase().replace(/\.$/, '');

export async function checkDomainRecord(domain: string, target: string, dns: DnsLookup, depth = 0): Promise<boolean> {
  const d = clean(domain), t = clean(target);
  if (!/^[a-z0-9.-]{3,253}$/.test(d) || !/^[a-z0-9.-]{3,253}$/.test(t) || d === t) return false;
  const chain = await dns.cname(d);
  if (chain.some((c) => clean(c) === t)) return true;
  // a CNAME through another name that itself leads to the target (one hop more, no loops)
  if (depth < 2) for (const c of chain) if (await checkDomainRecord(c, t, dns, depth + 1)) return true;
  const [mine, theirs, mine6, theirs6] = await Promise.all([dns.a(d), dns.a(t), dns.aaaa(d), dns.aaaa(t)]);
  if (chain.length === 0 && theirs.length > 0 && mine.length > 0 && mine.every((ip) => theirs.includes(ip))) return true;
  return chain.length === 0 && theirs6.length > 0 && mine6.length > 0 && mine6.every((ip) => theirs6.includes(ip)) && mine.length === 0;
}
