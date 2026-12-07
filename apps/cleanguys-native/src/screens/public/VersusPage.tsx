import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function VersusPage({ params }: ScreenProps) { return <DocScreen path={`/versus/${params.rest}`} />; }
