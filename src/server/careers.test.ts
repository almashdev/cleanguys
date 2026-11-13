import { describe, expect, it } from 'vitest';
import { feedUrl, ownRoles } from './careers';

const feed = { updated_at: '2026-11-13T00:00:00Z', roles: [
  { id: 'r1', title: 'Crew Member', business: 'cleanguys', type: 'Full time', location: 'Greater Toronto Area', summary: 'Exterior work across the GTA.', apply_url: 'https://almash.ca/careers/crew-member/apply', pay: 'secret figure' },
  { id: 'r2', title: 'Designer', business: 'another-business', type: 'Contract', location: 'Remote', summary: 'Not ours.', apply_url: 'https://almash.ca/careers/designer/apply' },
  { id: 'r3', title: 'Bad Link', business: 'cleanguys', apply_url: 'https://evil.example.test/apply' },
  { id: 'r4', business: 'cleanguys', apply_url: 'https://almash.ca/careers/x/apply' },
  null
] };
describe('careers sync', () => {
  it('reads the central feed for this business', () => {
    expect(feedUrl()).toBe('https://almash.ca/api/careers/roles?business=cleanguys');
  });
  it('shows only this business\'s roles', () => {
    expect(ownRoles(feed).map((r) => r.title)).toEqual(['Crew Member']);
  });
  it('never carries pay into this site', () => {
    expect(JSON.stringify(ownRoles(feed))).not.toContain('secret figure');
  });
  it('Apply always opens the central application on almash.ca', () => {
    expect(ownRoles(feed)[0]!.applyUrl).toBe('https://almash.ca/careers/crew-member/apply');
    expect(ownRoles(feed).some((r) => r.applyUrl.includes('evil'))).toBe(false);
  });
  it('drops malformed rows and survives a broken feed', () => {
    expect(ownRoles(null)).toEqual([]);
    expect(ownRoles({ roles: 'x' })).toEqual([]);
  });
});
