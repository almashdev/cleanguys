import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function PartnerHome({ params }: ScreenProps) { return <DocScreen path={`/wl/${params.host}`} />; }
