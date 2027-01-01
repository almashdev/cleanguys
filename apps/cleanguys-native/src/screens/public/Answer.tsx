import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function Answer({ params }: ScreenProps) { return <DocScreen path={`/answers/${params.slug}`} />; }
