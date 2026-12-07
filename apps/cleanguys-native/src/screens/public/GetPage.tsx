import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function GetPage({ params }: ScreenProps) { return <DocScreen path={`/get/${params.rest}`} />; }
