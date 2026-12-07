import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function ServicePlace({ params }: ScreenProps) { return <DocScreen path={`/services/${params.service}/${params.place}`} />; }
