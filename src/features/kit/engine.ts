// The writing kit for programmatic pages: text built from banks written for CleanGuys, with the variant of each part
// chosen by a hash of the page address, so a page always reads the same and sibling pages read differently.
// Engine pattern from CarmaCars features/kit/engine.ts; every bank here is CleanGuys' own (no car words).
// Rule: a sentence states only what is true of every page it can land on. Local numbers are never written here; they
// come from the facts block, which shows a fact only when the database has it.
export interface KitInput { path: string; service: string; serviceSlug: string; place: string; region: string; parent?: string | null; seasonal: boolean; includes: readonly string[] }
export interface KitText { paragraphs: string[]; steps: string[]; words: number }

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** The variant of one part for one page: stable for the address, independent between parts. */
export const pick = <T>(bank: readonly T[], path: string, part: string): T => bank[hash(`${part}|${path}`) % bank.length]!;
const fill = (t: string, i: KitInput): string => t
  .replace(/\{service\}/g, i.service.toLowerCase()).replace(/\{Service\}/g, i.service)
  .replace(/\{place\}/g, i.place).replace(/\{region\}/g, i.region === i.place ? 'the city' : `${i.region} Region`)
  .replace(/\{area\}/g, i.parent ? `${i.place} and the rest of ${i.parent}` : i.place);
export const wordCount = (s: string): number => (s.match(/[A-Za-z0-9'’-]+/g) ?? []).length;

import { CLOSING, HOW, INCLUDES_LEAD, INTRO, LOCAL, PROPERTY, SEASONAL, SERVICE_NOTES, STEPS, YEAR_ROUND } from './banks';

export function kitText(i: KitInput): KitText {
  const p = (bank: readonly string[], part: string) => fill(pick(bank, i.path, part), i);
  const notes = SERVICE_NOTES[i.serviceSlug] ?? SERVICE_NOTES.default!;
  // two different service notes, both chosen by the address
  const first = hash(`note1|${i.path}`) % notes.length;
  const second = (first + 1 + (hash(`note2|${i.path}`) % (notes.length - 1))) % notes.length;
  const includes = i.includes.length ? `${p(INCLUDES_LEAD, 'includes')} ${i.includes.slice(0, 5).map((x) => x.charAt(0).toLowerCase() + x.slice(1)).join('; ')}.` : null;
  const paragraphs = [
    p(INTRO, 'intro'),
    `${fill(notes[first]!, i)} ${fill(notes[second]!, i)}`,
    includes,
    p(PROPERTY, 'property'),
    p(LOCAL, 'local'),
    p(i.seasonal ? SEASONAL : YEAR_ROUND, 'season'),
    p(HOW, 'how'),
    p(CLOSING, 'closing')
  ].filter((x): x is string => !!x);
  const steps = pick(STEPS, i.path, 'steps').map((s) => fill(s, i));
  return { paragraphs, steps, words: wordCount([...paragraphs, ...steps].join(' ')) };
}

// ------------------------------------------------------------------ checks the test runs over every address
export function fleschReadingEase(text: string): number {
  const sentences = Math.max(1, (text.match(/[.!?]+(\s|$)/g) ?? []).length);
  const words = text.match(/[A-Za-z']+/g) ?? [];
  const syllables = words.reduce((n, w) => n + Math.max(1, (w.toLowerCase().replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g) ?? []).length), 0);
  return 206.835 - 1.015 * (words.length / sentences) - 84.6 * (syllables / Math.max(1, words.length));
}
/** Share of five-word shingles two texts have in common (Jaccard). */
export function similarity(a: string, b: string): number {
  const sh = (t: string) => { const w = t.toLowerCase().match(/[a-z0-9']+/g) ?? []; const s = new Set<string>(); for (let k = 0; k + 5 <= w.length; k++) s.add(w.slice(k, k + 5).join(' ')); return s; };
  const x = sh(a), y = sh(b);
  let both = 0;
  for (const s of x) if (y.has(s)) both++;
  return both / Math.max(1, x.size + y.size - both);
}
