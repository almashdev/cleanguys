import { ImageResponse } from 'next/og';
import { ogHandler } from '@almash/kit/seo';
import { BRAND } from '@/lib/site';

// The share image, drawn from a title in the CleanGuys colours.
export const GET = ogHandler({ ImageResponse, brand: 'CleanGuys', style: { background: BRAND.ink, foreground: BRAND.paper, accent: BRAND.teal }, logo: { file: 'logo-on-dark.png', width: 320, height: 120 } });
