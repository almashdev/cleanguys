// What is true of a service through the year, for the service and place pages: the good months, worked out from the
// published climate normals of the place (kit place data), how often the work is usually needed, how to get ready and how a
// visit goes. General advice about the work only: no price, no count and no promise about a place.
import path from 'node:path';
import { dataset } from '@almash/kit/place-data';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
const DIR = path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'place-data');
export interface Climate { temp: number[]; station: string; snowCm: number | null; source: string }
/** The climate normals of a place in Ontario by its short slug ("oakville"), or null when none are published near it. */
export function climateOf(slug: string): Climate | null {
  const d = dataset('climate', DIR); const r = d?.rows[`canada-ontario-${slug}`] as { tempC?: unknown; station?: unknown; snowCm?: unknown } | undefined;
  if (!r || !Array.isArray(r.tempC) || r.tempC.length !== 12) return null;
  return { temp: r.tempC.map(Number), station: String(r.station ?? ''), snowCm: typeof r.snowCm === 'number' ? r.snowCm : null, source: d!.source.name };
}
/** "April to October", "October and November", "December to March" (across the new year). */
export function monthSpan(on: readonly boolean[]): string {
  if (on.every(Boolean)) return 'Any month';
  const start = on.findIndex((x, i) => x && !on[(i + 11) % 12]);
  if (start < 0) return '';
  const runs: string[] = [];
  for (let k = 0; k < 12; k++) {
    const i = (start + k) % 12;
    if (!on[i] || on[(i + 11) % 12]) continue;
    let n = 1; while (on[(i + n) % 12]) n++;
    runs.push(n === 1 ? MONTHS[i]! : `${MONTHS[i]} ${n === 2 ? 'and' : 'to'} ${MONTHS[(i + n - 1) % 12]}`);
  }
  return runs.join(', then ');
}
interface Rule { good: (t: number, month: number) => boolean; why: string; often: string; ready: readonly string[] }
const warm = (min: number) => (t: number) => t >= min;
const RULES: Record<string, Rule> = {
  'window-cleaning': { good: warm(5), why: 'These months average 5 degrees or more, so water does not freeze on the glass.',
    often: 'Twice a year suits many homes: once in spring to take off winter grime, once in fall before the cold. Storefronts and lobbies often need it every month.',
    ready: ['Close the windows and unlock any that need opening.', 'Move plants and ornaments off the inside sills if you want the inside done.', 'Tell us about a window that leaks or a screen that is stuck.'] },
  'gutter-cleaning': { good: (t, m) => (m === 3 || m === 4 || m === 9 || m === 10) && t > 2, why: 'Spring clears what winter left, and late fall clears the leaves before water can freeze in the troughs.',
    often: 'We recommend at least twice a year, in late spring and late fall. A roof under tall trees may need a third visit.',
    ready: ['Move cars and patio furniture away from the walls.', 'Unlock side gates so the ladder can reach every side.', 'Point out any place where water runs over the edge.'] },
  'pressure-washing': { good: warm(5), why: 'These months average 5 degrees or more, so the wash water drains away and does not turn to ice.',
    often: 'Once a year keeps most driveways, decks and patios clear of moss and grime. A shaded, damp corner may need it sooner.',
    ready: ['Clear furniture, planters and toys off the area.', 'Close windows and doors near the work.', 'Show the crew the outdoor tap.'] },
  'driveway-sealing': { good: warm(12), why: 'Sealer cures best on a warm, dry surface. These months average 12 degrees or more.',
    often: 'Every two to three years is common for an asphalt driveway. New asphalt needs time to harden first.',
    ready: ['Move every car off the driveway and out of the garage if you need it that day.', 'Turn off sprinklers the evening before.', 'Plan to keep off the surface until the crew says it is dry.'] },
  landscaping: { good: warm(5), why: 'Most lawns and plants grow once the average is above 5 degrees.',
    often: 'Lawns are usually cut every week or two in the growing season. Beds and hedges need a few visits a year.',
    ready: ['Pick up toys, hoses and pet waste.', 'Unlock the gate to the back.', 'Mark new plants you want left alone.'] },
  'snow-removal': { good: (t) => t <= 2, why: 'These months average 2 degrees or less, so snow is likely to stay on the ground.',
    often: 'After each snowfall that needs it. Many people arrange the whole winter before the first storm.',
    ready: ['Mark edges, curbs and garden beds before the first snow.', 'Move cars before the crew comes, if you can.', 'Say where the snow can be piled.'] },
  'junk-removal': { good: () => true, why: 'Junk removal does not depend on the season. A dry day makes carrying easier.',
    often: 'When you need it: after a move, a renovation or a clear-out.',
    ready: ['Put everything that goes in one place if you can.', 'Label anything that must stay.', 'Tell us about stairs, elevators and heavy items.'] },
  'leaf-cleanup': { good: (t, m) => (m === 9 || m === 10) && t > 0, why: 'The leaves come down in these two months, before the ground freezes.',
    often: 'One visit after the last leaves fall, or two when large trees drop them in waves.',
    ready: ['Pick up toys, hoses and furniture from the lawn.', 'Unlock the gate to the back.', 'Say whether the leaves go to the curb or away with us.'] },
  'spring-cleanup': { good: (t, m) => (m === 3 || m === 4) && t > 2, why: 'The ground has thawed and the growing season is starting.',
    often: 'Once a year, as soon as the lawn is dry enough to walk on.',
    ready: ['Pick up anything left out over the winter.', 'Unlock the gate to the back.', 'Point out beds or bulbs to work around.'] }
};
export interface Season { span: string; months: boolean[]; why: string; often: string; ready: readonly string[] }
export function seasonOf(service: string, c: Climate): Season | null {
  const r = RULES[service]; if (!r) return null;
  const months = c.temp.map((t, i) => r.good(t, i));
  return months.some(Boolean) ? { span: monthSpan(months), months, why: r.why, often: r.often, ready: r.ready } : null;
}
export const SEASON_SERVICES = Object.keys(RULES);
/** How a job runs in this build, from the quote to the invoice (quotes, agreement, crew checklist and photos). */
export const VISIT: ReadonlyArray<{ when: string; title: string; sub: string }> = [
  { when: '1', title: 'You ask', sub: 'Choose the services, answer a few questions and add photos if you like. You get a request number at once.' },
  { when: '2', title: 'We price it in writing', sub: 'The quote comes by email within one business day and lists each service on its own line.' },
  { when: '3', title: 'You pick the day', sub: 'Accept online, choose your date and sign. Nothing is booked before that.' },
  { when: '4', title: 'The crew comes', sub: 'They take photos before they start, do the work on the list, take photos after and leave the site tidy.' },
  { when: '5', title: 'You check, then pay', sub: 'We email you when the job is done and send the invoice. If something is not right, tell us and we sort it out.' }
];
