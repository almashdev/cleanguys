import '@almash/kit/blog/blog.css';
import { AllServices } from '@/features/seo/AllServices';
import { notFound } from 'next/navigation';
import { BlogPostView, postMeta } from '@almash/kit/blog/pages';
import { NOTES } from '@/features/notes/config';
import { SITE } from '@/lib/site';
import { publishedNote } from '@/server/notes';

export const dynamic = 'force-dynamic';
interface Props { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const p = await publishedNote((await params).slug);
  return p ? postMeta(SITE, NOTES, p) : { title: 'Not found', robots: { index: false } };
}
export default async function Note({ params }: Props) {
  const p = await publishedNote((await params).slug);
  if (!p) notFound();
  return <div className="pt-28"><div className="notes-page sm:px-2 lg:px-4"><BlogPostView seo={SITE} cfg={NOTES} post={p} /></div><div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8"><AllServices /></div></div>;
}
