import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function PlaceHub({ params }: ScreenProps) { return <DocScreen path={`/in/${params.place}`} />; }
