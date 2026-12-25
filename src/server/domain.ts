import 'server-only';
import { promises as dns } from 'node:dns';
import { checkOwnDomain, type DnsLookup } from './domain-dns';

const real: DnsLookup = { cname: (h) => dns.resolveCname(h).catch(() => []), a: (h) => dns.resolve4(h).catch(() => []), aaaa: (h) => dns.resolve6(h).catch(() => []), txt: (h) => dns.resolveTxt(h).catch(() => []) };
/** The company's TXT record is there and the domain points at our server for partner sites. */
export const ownDomainState = (domain: string, target: string, token: string) => checkOwnDomain(domain, target, token, real);
