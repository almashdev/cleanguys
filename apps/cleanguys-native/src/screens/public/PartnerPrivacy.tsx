import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function PartnerPrivacy({ params }: ScreenProps) { return <DocScreen path={`/wl/${params.host}/privacy`} />; }
