// Proof that a company controls its own domain: the domain's DNS record leads to the site's free address
// (<name>.<root>). A CNAME to it is the usual record; a bare domain (no CNAME allowed at the apex) can instead use the
// same server addresses as the free address. Lookups are passed in so a test never touches the network.
export interface DnsLookup { cname(host: string): Promise<string[]>; a(host: string): Promise<string[]>; aaaa(host: string): Promise<string[]> }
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
