import { describe, expect, it } from 'vitest';
import { applyUrl, ownRoles } from './careers';

const feed = { roles: [
  { slug: 'crew-member', business: 'cleanguys', brands: ['cleanguys'], title: 'Crew Member', summary: 'Exterior work across the GTA.', duties: ['Clean windows'], requirements: ['Valid licence'], work_mode: 'in_person', pay: 'secret figure', posted_at: '2026-11-01' },
  { slug: 'executive-assistant', business: 'almash', brands: ['almash', 'cleanguys'], title: 'Executive Assistant', summary: 'Shared role.', work_mode: 'remote' },
  { slug: 'designer', business: 'other-brand', brands: ['other-brand'], title: 'Designer', work_mode: 'remote' },
  { slug: '../bad', business: 'cleanguys', title: 'Bad slug' },
  null
] };
describe('careers sync', () => {
  it('shows only this business\'s roles, including shared roles tagged with it', () => {
    expect(ownRoles(feed).map((r) => r.slug)).toEqual(['crew-member', 'executive-assistant']);
  });
  it('never carries pay into this site', () => {
    expect(JSON.stringify(ownRoles(feed))).not.toContain('secret figure');
  });
  it('drops malformed rows and survives a broken feed', () => {
    expect(ownRoles(null)).toEqual([]);
    expect(ownRoles({ roles: 'x' })).toEqual([]);
  });
  it('apply opens the central application with the role selected', () => {
    expect(applyUrl('https://almash.ca/careers/', 'crew-member')).toBe('https://almash.ca/careers/crew-member/apply?from=cleanguys');
  });
});
