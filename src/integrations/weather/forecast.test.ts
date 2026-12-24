import { describe, expect, it } from 'vitest';
import { readStations, wetChance } from './forecast';

const e = (v: unknown) => ({ en: v });
const period = (name: string, text: string, t: [string, number], wind: Array<[number, number]> = []) => ({ period: { value: e(name) }, textSummary: e(text),
  temperatures: { temperature: [{ class: e(t[0]), value: e(t[1]) }] }, ...(wind.length ? { winds: { periods: wind.map(([s, g]) => ({ speed: { value: e(s) }, gust: { value: e(g) }, bearing: null })) } } : {}) });
const feature = (timestamp: string, forecasts: unknown[]) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [-79.04, 43.86] }, properties: { name: { en: 'Ajax', fr: 'Ajax' }, forecastGroup: { timestamp: e(timestamp), forecasts } } });

describe('the forecast in words', () => {
  it.each([['Sunny. High 20.', 0], ['Cloudy with 60 percent chance of showers. High 12.', 60], ['Mainly sunny. Risk of thunderstorms late in the afternoon. High 28.', 30], ['Periods of rain. Amount 10 mm. High 9.', 100],
    ['Snow ending early in the evening then mainly cloudy with 40 percent chance of flurries.', 40], ['Mainly cloudy with 30 percent chance of showers in the morning. Rain beginning in the afternoon.', 100]])('%s is %i', (text, pct) => expect(wetChance(text)).toBe(pct));
});
describe('a city page', () => {
  it('dates the periods from the issue day in Toronto, reads the wind, and takes the lower night', () => {
    // issued 21:40 UTC on Wednesday February 5, 2025, 16:40 in Toronto
    const [s] = readStations({ features: [feature('2025-02-05T21:40:00Z', [period('Wednesday night', 'Clear. Low minus 19.', ['low', -19]), period('Thursday', 'Cloudy. Snow beginning in the morning. High minus 4.', ['high', -4], [[10, 0], [30, 50]]),
      period('Thursday night', 'Low minus 7.', ['low', -7]), period('Friday', 'Sunny. High zero.', ['high', 0])])] });
    expect(s).toMatchObject({ name: 'Ajax', lat: 43.86, lng: -79.04 });
    expect(s!.days).toEqual([{ day: '2025-02-06', wet_pct: 100, wind_kmh: 50, low_c: -19, high_c: -4, text: 'Cloudy. Snow beginning in the morning. High minus 4.' },
      { day: '2025-02-07', wet_pct: 0, wind_kmh: null, low_c: -7, high_c: 0, text: 'Sunny. High zero.' }]);
  });
  it('a late evening issue belongs to that evening in Toronto, not the next day in UTC', () => {
    const [s] = readStations({ features: [feature('2025-02-06T03:30:00Z', [period('Wednesday night', 'Clear.', ['low', -5]), period('Thursday', 'Sunny.', ['high', 1])])] });
    expect(s!.days[0]!.day).toBe('2025-02-06');
  });
  it('an answer of another shape gives nothing instead of failing', () => {
    expect(readStations(null)).toEqual([]);
    expect(readStations({ features: [{}, { properties: { name: e('Ajax') } }] })).toEqual([]);
  });
});
