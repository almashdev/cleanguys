'use client';
import '@almash/kit/bug-report/bug-report.css';
import '@almash/kit/guide-me/guide-me.css';
import { BugReportButton } from '@almash/kit/bug-report/button';
import { GuideMe } from '@almash/kit/guide-me/coach';
import { box } from '@/features/uploads/boxes';
import { FLOWS } from './flows';

// The staff header's help (0059, as the Almash site has it): Guide me and Report a bug (the button is also copied above any
// open pop-up, and is a left-edge tab on a phone: kit bug-report.css under 48rem). The client's Guide me in the account.
const BASES = [''];
const QUIET = 'min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 transition-colors duration-200 hover:bg-slate-100';
export function StaffHelp({ role }: { role: string }) {
  return (
    <span className="flex items-center gap-1">
      <GuideMe flows={FLOWS} portal="staff" admin={role === 'admin'} functions={[role]} bases={BASES} buttonClass={QUIET} quietClass={QUIET} />
      <BugReportButton portal="staff" uploads={box('staff')} mineHref="/staff/bug-reports" buttonClass={QUIET} primaryClass="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground" />
    </span>
  );
}
export function ClientGuide() {
  return <GuideMe flows={FLOWS} portal="account" people="client" bases={BASES} endpoint="/api/guide-me?as=client" buttonClass={QUIET} quietClass={QUIET} />;
}
