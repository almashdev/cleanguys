'use client';
import '@almash/kit/plans/plans.css';
import { useActionState } from 'react';
import { PlanPicker } from '@almash/kit/plans';
import type { PlanData } from '@almash/kit/plans/model';
import { planAction, type SubState } from '@/server/actions/sub';
import { PLAN_WORDS } from './plan';

// Free and Pro side by side, in the brand's teal. The action answers in words, or sends the company to the pay page.
const teal = { '--pl-accent': 'var(--primary)', '--pl-on-accent': 'var(--primary-foreground)', '--pl-focus': 'var(--primary)', '--pl-surface': 'transparent', '--pl-text': 'inherit' } as React.CSSProperties;
export function PlanCard({ d }: { d: PlanData }) {
  const [s, run] = useActionState(planAction, { ok: true, message: '' } as SubState);
  return <div style={teal}><PlanPicker d={d} action={run} words={PLAN_WORDS} message={s.message ? { ok: s.ok, text: s.message } : null} /></div>;
}
