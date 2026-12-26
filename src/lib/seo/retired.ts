import { loadWorldPlaces } from '@almash/kit/world-places';
import { retiredPlaces } from '@almash/kit/src/seo/removed-pages.ts';
import { DIR, placeIndex, sameTown } from './world.ts';

// REQ-084 + the removed-page rule (kit removed-pages, platform REQ-101): CleanGuys serves every country, every state or province,
// every Ontario city and every Ontario neighbourhood. Any other world place (a town elsewhere in Canada or abroad) answers one
// permanent redirect to its nearest served place; a place with no served parent goes to Canada.
let retired: ((slug: string) => string | null) | null = null;
export const retiredSlug = (slug: string): string | null => sameTown(slug) ?? (retired ??= retiredPlaces(loadWorldPlaces(DIR).all(), (p) => placeIndex().bySlug.has(p.slug), 'canada'))(slug);
