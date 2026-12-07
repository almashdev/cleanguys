import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function PartnerService({ params }: ScreenProps) { return <DocScreen path={`/wl/${params.host}/services/${params.slug}`} />; }
