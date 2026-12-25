import type { BrandTheme } from '@almash/kit/native-app/theme';
// CleanGuys' tokens, the same values as the site's globals.css. `accent` is the pale teal behind teal words and `accentInk`
// the teal of the kit's badges: both must be readable on a card, so neither is ever the card's own colour.
// The site's --accent is its button teal, which is `ink` here, so native-style.json does not compare the two. The kit owns motion, spacing, type and reduced motion.
export const brand: BrandTheme = {
  name: 'CleanGuys',
  light: { ink: '#007C7A', ink2: '#006664', bg: '#FFFFFF', card: '#FFFFFF', surface: '#E8F1F1', text: '#000000', text2: '#4F625F', line: 'rgba(16,33,31,0.13)', accent: '#E9F7F6', accentInk: '#007C7A', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D', onInk: '#FFFFFF' },
  dark: { ink: '#2BB5AC', ink2: '#5FCBC4', bg: '#0C1514', card: '#142120', surface: '#1B2D2B', text: '#ECF4F3', text2: '#A6B9B6', line: 'rgba(236,244,243,0.14)', accent: '#12302E', accentInk: '#2BB5AC', ok: '#6FCF9F', warn: '#F0A060', bad: '#F08A80', onInk: '#0C1514' }
};
