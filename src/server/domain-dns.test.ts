import { describe, expect, it } from 'vitest';
import { checkDomainRecord, checkOwnDomain, type DnsLookup } from './domain-dns';

const zone = (z: { cname?: Record<string, string[]>; a?: Record<string, string[]>; aaaa?: Record<string, string[]>; txt?: Record<string, string[][]> }): DnsLookup => ({
  cname: async (h) => z.cname?.[h] ?? [], a: async (h) => z.a?.[h] ?? [], aaaa: async (h) => z.aaaa?.[h] ?? [], txt: async (h) => z.txt?.[h] ?? []
});
describe('own domain DNS proof', () => {
  it('accepts a CNAME to the free address, with or without the trailing dot and in any case', async () => {
    expect(await checkDomainRecord('Bee-Co.example.test', 'bee.cleanguys.ca', zone({ cname: { 'bee-co.example.test': ['bee.cleanguys.ca.'] } }))).toBe(true);
  });
  it('accepts a CNAME that goes through one more name', async () => {
    expect(await checkDomainRecord('bee-co.example.test', 'bee.cleanguys.ca', zone({ cname: { 'bee-co.example.test': ['edge.example.test'], 'edge.example.test': ['bee.cleanguys.ca'] } }))).toBe(true);
  });
  it('accepts a bare domain on the same server addresses', async () => {
    expect(await checkDomainRecord('bee-co.example.test', 'bee.cleanguys.ca', zone({ a: { 'bee-co.example.test': ['203.0.113.7'], 'bee.cleanguys.ca': ['203.0.113.7', '203.0.113.8'] } }))).toBe(true);
  });
  it('refuses a domain that points somewhere else, nowhere, or at another company\'s address', async () => {
    expect(await checkDomainRecord('bee-co.example.test', 'bee.cleanguys.ca', zone({ cname: { 'bee-co.example.test': ['other.cleanguys.ca'] } }))).toBe(false);
    expect(await checkDomainRecord('bee-co.example.test', 'bee.cleanguys.ca', zone({}))).toBe(false);
    expect(await checkDomainRecord('bee-co.example.test', 'bee.cleanguys.ca', zone({ a: { 'bee-co.example.test': ['198.51.100.9'], 'bee.cleanguys.ca': ['203.0.113.7'] } }))).toBe(false);
  });
  it('refuses nonsense and loops', async () => {
    expect(await checkDomainRecord('bee co', 'bee.cleanguys.ca', zone({}))).toBe(false);
    expect(await checkDomainRecord('a.example.test', 'bee.cleanguys.ca', zone({ cname: { 'a.example.test': ['b.example.test'], 'b.example.test': ['a.example.test'] } }))).toBe(false);
  });
});

describe('a domain is proven by the company\'s own TXT record', () => {
  const mine = `cleanguys-site-${'a'.repeat(32)}`, theirs = `cleanguys-site-${'b'.repeat(32)}`;
  const points = { cname: { 'bee-co.example.test': ['sites.cleanguys.ca'] } };
  const check = (z: Parameters<typeof zone>[0], token = mine) => checkOwnDomain('bee-co.example.test', 'sites.cleanguys.ca', token, zone(z));
  it('needs the record and the name pointing at us', async () => {
    expect(await check({ ...points, txt: { '_cleanguys.bee-co.example.test': [['v=other'], [mine]] } })).toBe('ok');
    expect(await check({ ...points, txt: { '_cleanguys.bee-co.example.test': [[mine.slice(0, 20), mine.slice(20)]] } })).toBe('ok');
    expect(await check({ txt: { '_cleanguys.bee-co.example.test': [[mine]] } })).toBe('point');
  });
  it('pointing at our server is no proof, and another company\'s token is no proof', async () => {
    expect(await check(points)).toBe('txt');
    expect(await check({ ...points, txt: { '_cleanguys.bee-co.example.test': [[theirs]] } })).toBe('txt');
    expect(await check({ ...points, txt: { '_cleanguys.bee-co.example.test': [[`${mine} and more`]] } })).toBe('txt');
    expect(await check({ ...points, txt: { 'bee-co.example.test': [[mine]] } })).toBe('txt');
    expect(await check({ ...points, txt: { '_cleanguys.bee-co.example.test': [['']] } }, '')).toBe('txt');
  });
});
