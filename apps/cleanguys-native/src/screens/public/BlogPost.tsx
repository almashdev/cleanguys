import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function BlogPost({ params }: ScreenProps) { return <DocScreen path={`/blog/${params.slug}`} />; }
