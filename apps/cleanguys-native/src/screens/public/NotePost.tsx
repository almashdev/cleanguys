import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';

export function NotePost({ params }: ScreenProps) { return <DocScreen path={`/notes/${params.slug}`} />; }
