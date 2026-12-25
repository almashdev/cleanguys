import { describe, expect, it } from 'vitest';
import { QUOTE_SERVICES } from '../quote-options';
import { climateOf, monthSpan, SEASON_SERVICES, seasonOf } from './season';

const months = (...on: number[]) => Array.from({ length: 12 }, (_, i) => on.includes(i));
describe('season', () => {
  it('names the months in words, also across the new year', () => {
    expect(monthSpan(months(3, 4, 5, 6))).toBe('April to July');
    expect(monthSpan(months(9, 10))).toBe('October and November');
    expect(monthSpan(months(11, 0, 1))).toBe('December to February');
    expect(monthSpan(months(3, 4, 9, 10))).toBe('April and May, then October and November');
    expect(monthSpan(months(6))).toBe('July');
    expect(monthSpan(Array(12).fill(true))).toBe('Any month');
    expect(monthSpan(Array(12).fill(false))).toBe('');
  });
  it('reads the published normals, and says nothing where there are none', () => {
    expect(climateOf('toronto')!.temp).toHaveLength(12);
    expect(climateOf('no-such-place')).toBeNull();
  });
  it('has advice for every service we quote, and good months that fit Toronto', () => {
    expect([...SEASON_SERVICES].sort()).toEqual(QUOTE_SERVICES.map((s) => s.slug).sort());
    const c = climateOf('toronto')!;
    const span = Object.fromEntries(SEASON_SERVICES.map((s) => [s, seasonOf(s, c)!.span]));
    expect(span).toEqual({ 'window-cleaning': 'April to October', 'gutter-cleaning': 'April and May, then October and November', 'pressure-washing': 'April to October', 'driveway-sealing': 'May to September',
      landscaping: 'April to October', 'snow-removal': 'December to March', 'junk-removal': 'Any month', 'leaf-cleanup': 'October and November', 'spring-cleanup': 'April and May' });
  });
  it('an unknown service has no season', () => { expect(seasonOf('boat-storage', climateOf('toronto')!)).toBeNull(); });
});
