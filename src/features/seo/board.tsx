import '@almash/kit/seo-viz/viz.css';
import '@almash/kit/seo-viz/viz-standalone.css';
import './board.css';
import type { VizLink, VizSection } from '@almash/kit/seo-viz';

// almash REQ-081: the SEO pages' data as sections of the kit board. Every figure comes from the same data the page text uses.
export { VizBoard, VizFaq } from '@almash/kit/seo-viz';
export const linkSection = (id: string, heading: string, links: VizLink[]): VizSection => ({ id, heading, icon: 'route', paras: [], links });
export const shortDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const dollars = (cents: number) => `$${(cents / 100).toLocaleString('en-CA', { maximumFractionDigits: 0 })}`;
