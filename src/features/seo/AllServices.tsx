import { allServicesSection } from '@/features/site-pages/seo';
import { VizBoard } from './board';

/** Every service we offer, linked: the list bar of the pages that are not about one service (almash REQ-012). */
export function AllServices() {
  return <div className="mt-10"><VizBoard idPrefix="vzs" sections={[allServicesSection()]} /></div>;
}
