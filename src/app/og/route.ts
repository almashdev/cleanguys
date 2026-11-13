import { ogHandler } from '@almash/kit/seo';
import { BRAND } from '@/lib/site';

// The share image, drawn from a title in the CleanGuys colours.
export const GET = ogHandler({ brand: 'CleanGuys', style: { background: BRAND.ink, foreground: BRAND.paper, accent: BRAND.teal } });
