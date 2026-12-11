import { DocScreen } from './DocView';
import type { ScreenProps } from '../../slice';

export function Unsubscribe({ params }: ScreenProps) { return <DocScreen path={params.done ? `/unsubscribe?done=${encodeURIComponent(params.done)}` : '/unsubscribe'} />; }
