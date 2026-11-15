import 'server-only';
import { promises as dns } from 'node:dns';
import { checkDomainRecord, type DnsLookup } from './domain-dns';

const real: DnsLookup = { cname: (h) => dns.resolveCname(h).catch(() => []), a: (h) => dns.resolve4(h).catch(() => []), aaaa: (h) => dns.resolve6(h).catch(() => []) };
/** The domain's DNS record points at the site's free address (a CNAME to it, or the same server addresses for a bare domain). */
export const domainPointsAtSite = (domain: string, target: string) => checkDomainRecord(domain, target, real);
