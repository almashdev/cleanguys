import '@almash/kit/social/social.css';
import { SocialPlanView, SOCIAL_INTRO, monthName, type SocialFormProps, type SocialPlan } from '@almash/kit/social';
import { ActionForm } from '@/features/staff/ActionForm';
import { PageTitle, Refused } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { decideSocialPost } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { env } from '@/lib/env';

// The social plan (almash REQ-008), built once in the kit (REQ-078, kit social): next month's posts are written for each
// channel on the plan day and wait here. Sales (or an Admin) edit, write again, approve or set aside each one; a post is
// marked posted only after approval.
function Form({ label, hidden, quiet, children }: SocialFormProps) {
  return <ActionForm action={decideSocialPost} label={label} tone={quiet ? 'quiet' : 'primary'} hidden={hidden}>{children}</ActionForm>;
}

export default async function SocialPlanPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireStaff('/staff/social');
  const sp = await searchParams;
  let d: SocialPlan;
  try { d = await door<SocialPlan>(me, 'staff_read', 'social', /^\d{4}-\d{2}-\d{2}$/.test(sp.month ?? '') ? { month: sp.month } : {}); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title={`Social plan: ${monthName(d.month)}`} sub={SOCIAL_INTRO} />
      <SocialPlanView plan={d} origin={env.siteOrigin} monthHref={(m) => `/staff/social?month=${m}`} Form={Form} />
    </>
  );
}
