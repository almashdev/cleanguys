import type { Metadata } from 'next';
import { AllServices } from '@/features/seo/AllServices';
import { AnswerList } from '@almash/kit/answers/view';
import { PageShell } from '@/components/page-shell';
import { ANSWERS } from '@/lib/answers';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMeta(SITE, PAGES.answers);

export default function Answers() {
  return <PageShell title="Answers before you book" intro="What people ask about exterior work on a home or a business in Toronto and the GTA." trail={[['Answers']]} path="/answers"><AnswerList all={ANSWERS} /><AllServices /></PageShell>;
}
