/** A Google Maps directions link from where the phone is (no key): the stops in order, the last one the destination.
 *  Maps takes nine stops on the way, so a longer day routes the first ten jobs. */
export function directions(stops: readonly string[]): string {
  const s = stops.filter(Boolean).slice(0, 10);
  const q = new URLSearchParams({ api: '1', travelmode: 'driving', destination: s[s.length - 1] ?? '' });
  if (s.length > 1) q.set('waypoints', s.slice(0, -1).join('|'));
  return `https://www.google.com/maps/dir/?${q}`;
}
