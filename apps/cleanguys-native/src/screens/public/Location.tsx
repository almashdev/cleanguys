import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function Location({ params }: ScreenProps) { return <DocScreen path={`/locations/${params.city}`} />; }
