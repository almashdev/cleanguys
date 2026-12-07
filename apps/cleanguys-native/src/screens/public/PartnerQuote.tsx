import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function PartnerQuote({ params }: ScreenProps) { return <DocScreen path={params.service ? `/wl/${params.host}/quote?service=${encodeURIComponent(params.service)}` : `/wl/${params.host}/quote`} />; }
