import type { Metadata } from 'next';
import { GridPage, gridMetadata } from '@/features/seo/GridPage';

// almash REQ-071: /get/<service>[/<property type>][/for/<use case>][/in/<place>] is built when asked; an unknown address answers 404.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string[] }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => gridMetadata((await params).slug);
export default async function Get({ params }: P) { return <GridPage parts={(await params).slug} />; }
