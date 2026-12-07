import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

// The free estimate form on its own page (the site's /quote). Prefilled from the link when it names a service.
export function QuoteRequest(_: ScreenProps) { return <DocScreen path="/quote" />; }
