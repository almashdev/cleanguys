import { describe, expect, it } from 'vitest';
import { heatLine, heatOf, hottest, type Warm } from './heat';

const NOW = Date.parse('2027-01-02T17:00:00Z'), ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const lead = (o: Partial<Warm> & { id?: string }) => ({ created_at: ago(2), status: 'new', form: 'contact', phone: null, message: null, in_service_area: true, follow_up_at: null, last_contact_at: null, ...o });

describe('leads hottest first', () => {
  it('a fresh quote request with a phone is hot and says why', () => {
    const h = heatOf(lead({ created_at: ago(0.5), form: 'quote', phone: '+15550100' }), NOW);
    expect(h).toMatchObject({ score: 65, level: 'Hot' });
    expect(heatLine(h)).toBe('Hot: just came in, asked for a quote, left a phone number');
  });
  it('a due contact goes up; one we spoke to today, one outside the area and a game win go down', () => {
    expect(heatOf(lead({ last_contact_at: ago(3), follow_up_at: ago(1) }), NOW).score).toBe(40);
    expect(heatOf(lead({ last_contact_at: ago(3), phone: '+15550100' }), NOW).score).toBe(0);
    expect(heatOf(lead({ form: 'quote', in_service_area: false }), NOW).score).toBe(15);
    expect(heatOf(lead({ form: 'game' }), NOW).score).toBe(5);
  });
  it('a closed lead has no heat, and equal heat keeps the order it came in', () => {
    expect(heatLine(heatOf(lead({ status: 'won', form: 'quote' }), NOW))).toBeNull();
    const rows = [lead({ id: 'a' }), lead({ id: 'b' }), lead({ id: 'c', form: 'quote' })];
    expect(hottest(rows, NOW).map((r) => (r as { id?: string }).id)).toEqual(['c', 'a', 'b']);
  });
});
