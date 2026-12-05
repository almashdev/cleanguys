import type { Metadata } from 'next';
import { VersusPage, versusMetadata } from '@/features/seo/VersusPage';

// almash REQ-071: /versus/<service>/<other service>[/in/<place>], the two in alphabetical order.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string[] }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => versusMetadata((await params).slug);
export default async function Versus({ params }: P) { return <VersusPage parts={(await params).slug} />; }
