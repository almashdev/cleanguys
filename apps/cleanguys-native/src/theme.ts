// CleanGuys' design tokens for the app, the same values as the site's globals.css (teal primary, motion 120, 200 and
// 240 ms with ease-in-out, alpha borders, 44 pt targets). Dark mode shows depth with lighter surfaces.
export const light = { ink: '#007C7A', ink2: '#006664', bg: '#F7FAFA', card: '#FFFFFF', surface: '#E8F1F1', text: '#10211F', text2: '#4F625F', line: 'rgba(16,33,31,0.13)', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D', onInk: '#FFFFFF' };
export const dark: typeof light = { ink: '#2BB5AC', ink2: '#5FCBC4', bg: '#0C1514', card: '#142120', surface: '#1B2D2B', text: '#ECF4F3', text2: '#A6B9B6', line: 'rgba(236,244,243,0.14)', ok: '#6FCF9F', warn: '#F0A060', bad: '#F08A80', onInk: '#0C1514' };
export type Colors = typeof light;
export const motion = { t1: 120, t2: 200, t3: 240, stagger: 40 } as const;
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
export const radius = { outer: 16, pad: 6, get inner() { return this.outer - this.pad; } };
export const HIT = 44;
/** Text sizes; inputs are 16 or more so iOS never zooms. */
export const type = { small: 13, body: 16, input: 16, h2: 20, h1: 26 } as const;
