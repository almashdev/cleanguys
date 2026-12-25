'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DataCheckPopup, type Issue } from '@/features/checks/DataCheckPopup';

/** What is missing on the company's record: in full on Home and Account, one line on the other pages so the page itself
 *  stays at the top of a phone. */
export function RecordChecks({ issues }: { issues: Issue[] }) {
  const path = usePathname();
  if (!issues.length) return null;
  if (path === '/subcontractor' || path === '/subcontractor/onboarding') {
    return <DataCheckPopup issues={issues} who="your company record">{path === '/subcontractor' ? <p className="text-sm"><Link className="font-semibold text-teal-800 underline" href="/subcontractor/onboarding">Open Account to fix these details</Link></p> : null}</DataCheckPopup>;
  }
  return <p className="mb-6 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-900">{issues.length === 1 ? '1 detail' : `${issues.length} details`} on your company record to fix. <Link className="inline-flex min-h-11 items-center font-semibold underline" href="/subcontractor/onboarding">Open Account</Link></p>;
}
