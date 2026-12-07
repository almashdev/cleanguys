import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function ServiceDetail({ params }: ScreenProps) { return <DocScreen path={`/services/${params.service}`} />; }
