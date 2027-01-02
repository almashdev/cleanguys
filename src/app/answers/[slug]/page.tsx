import type { Metadata } from 'next';
import { AllServices } from '@/features/seo/AllServices';
import { notFound } from 'next/navigation';
import { answerBySlug, answerNodes, answerPath } from '@almash/kit/answers';
import { AnswerBody } from '@almash/kit/answers/view';
import { JsonLd } from '@/components/json-ld';
import { PageShell } from '@/components/page-shell';
import { ANSWERS } from '@/lib/answers';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };
const find = async (p: Props) => answerBySlug(ANSWERS, (await p.params).slug) ?? notFound();

export async function generateMetadata(p: Props): Promise<Metadata> {
  const a = await find(p);
  return pageMeta(SITE, { title: a.title, description: a.description, path: answerPath(a) });
}

export default async function Answer(p: Props) {
  const a = await find(p);
  return (
    <PageShell title={a.question} trail={[['Answers', '/answers'], [a.question]]} path={answerPath(a)}>
      <AnswerBody page={a} all={ANSWERS} button="inline-flex min-h-14 items-center justify-center rounded-xl bg-primary px-8 text-lg font-semibold text-primary-foreground hover:bg-primary/90" />
      <AllServices />
      <JsonLd nodes={answerNodes(SITE, a).slice(1)} />
    </PageShell>
  );
}
