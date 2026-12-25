import { describe, expect, it } from 'vitest';
import { QUOTE_SERVICES } from '@/lib/quote-options';
import { costSection, serviceSections } from '@/features/site-pages/service-sections';
import { CHOICES, COST } from './cost';

describe('what a service costs', () => {
  it('every service says what moves its price, and no figure is written in the words', () => {
    expect(Object.keys(COST).sort()).toEqual(QUOTE_SERVICES.map((s) => s.slug).sort());
    expect(JSON.stringify([COST, CHOICES])).not.toMatch(/\$\s?\d|\d+ ?dollars/i);
  });
  it('shows a price only when there is one', () => {
    const s = QUOTE_SERVICES[0]!;
    expect(costSection(s)[0]!.stats).toBeUndefined();
    expect(costSection(s, 14900)[0]!.paras[0]).toContain('$149');
    expect(costSection(s, null, ' in Oakville')[0]!.heading).toBe('What does window cleaning cost in Oakville?');
  });
  it('answers the comparison on the page of the service that does the work', () => {
    const ids = (slug: string) => serviceSections(QUOTE_SERVICES.find((s) => s.slug === slug)!).map((x) => x.id);
    expect(ids('pressure-washing')).toContain('choice'); expect(ids('junk-removal')).toContain('choice'); expect(ids('landscaping')).not.toContain('choice');
  });
});
