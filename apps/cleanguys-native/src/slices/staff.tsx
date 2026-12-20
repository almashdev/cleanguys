import type { ReactNode } from 'react';
import { emptySlice, type AuthMethod, type Slice } from '../slice';
import { StaffSignIn } from '../screens/staff/StaffSignIn';
import { StaffRestore } from '../screens/staff/StaffRestore';
import { StaffSettings } from '../screens/staff/StaffSettings';
import { StaffHome } from '../screens/staff/StaffHome';
import { StaffMenu } from '../screens/staff/StaffMenu';
import { StaffJobs } from '../screens/staff/StaffJobs';
import { StaffJob } from '../screens/staff/StaffJob';
import { StaffQuotes } from '../screens/staff/StaffQuotes';
import { StaffQuote } from '../screens/staff/StaffQuote';
import { StaffLeads } from '../screens/staff/StaffLeads';
import { StaffLead } from '../screens/staff/StaffLead';
import { StaffDisputes } from '../screens/staff/StaffDisputes';
import { StaffDispute } from '../screens/staff/StaffDispute';
import { StaffSubs } from '../screens/staff/StaffSubs';
import { StaffSub } from '../screens/staff/StaffSub';
import { StaffCheckIns } from '../screens/staff/StaffCheckIns';
import { StaffSchedule } from '../screens/staff/StaffSchedule';
import { StaffPayments } from '../screens/staff/StaffPayments';
import { StaffPayouts } from '../screens/staff/StaffPayouts';
import { StaffAccounting } from '../screens/staff/StaffAccounting';
import { StaffKpis } from '../screens/staff/StaffKpis';
import { StaffTips } from '../screens/staff/StaffTips';
import { StaffReviews } from '../screens/staff/StaffReviews';
import { StaffApprovals } from '../screens/staff/StaffApprovals';
import { StaffPromos } from '../screens/staff/StaffPromos';
import { StaffListings } from '../screens/staff/StaffListings';
import { StaffSocial } from '../screens/staff/StaffSocial';
import { StaffIncidents } from '../screens/staff/StaffIncidents';
import { staff, useMe } from '../screens/staff/parts';

// The staff slice: sign-in through the Almash hub with the second step, the Staff portal (Overview, Jobs and the menu of
// every staff page the role may open) and its pages. A suspended person sees only the restore request, as on the site.
const Gate = ({ children }: { children: ReactNode }) => { const me = useMe(); return me?.suspended ? <StaffRestore /> : <>{children}</>; };
const auth: AuthMethod = { role: 'staff', label: 'Staff', blurb: 'CleanGuys staff: sign in with Almash and your second step.', Component: StaffSignIn, probe: async () => (await staff.me()).ok };

export const slice: Slice = {
  ...emptySlice,
  auth: [auth],
  portals: [{ id: 'staff', label: 'Staff', role: 'staff', tabs: [
    { id: 'overview', label: 'Overview', render: () => <Gate><StaffHome /></Gate> },
    { id: 'jobs', label: 'Jobs', render: () => <Gate><StaffJobs /></Gate> },
    { id: 'more', label: 'More', render: () => <Gate><StaffMenu /></Gate> }
  ] }],
  screens: {
    StaffSignIn: { title: 'Sign in', Component: () => <StaffSignIn onDone={() => {}} /> },
    StaffRestore: { title: 'Your access', Component: () => <StaffRestore /> },
    StaffSettings: { title: 'Your sign-in', Component: () => <StaffSettings /> },
    StaffHome: { title: 'Overview', Component: () => <Gate><StaffHome /></Gate> },
    StaffJobs: { title: 'Jobs', Component: ({ params }) => <Gate><StaffJobs params={params} /></Gate> },
    StaffJob: { title: 'Job', Component: ({ params }) => <Gate><StaffJob params={params} /></Gate> },
    StaffQuotes: { title: 'Quotes', Component: ({ params }) => <Gate><StaffQuotes params={params} /></Gate> },
    StaffQuote: { title: 'Quote', Component: ({ params }) => <Gate><StaffQuote params={params} /></Gate> },
    StaffLeads: { title: 'Leads', Component: ({ params }) => <Gate><StaffLeads params={params} /></Gate> },
    StaffLead: { title: 'Lead', Component: ({ params }) => <Gate><StaffLead params={params} /></Gate> },
    StaffDisputes: { title: 'Disputes', Component: () => <Gate><StaffDisputes /></Gate> },
    StaffDispute: { title: 'Dispute', Component: ({ params }) => <Gate><StaffDispute params={params} /></Gate> },
    StaffSubs: { title: 'Subcontractors', Component: ({ params }) => <Gate><StaffSubs params={params} /></Gate> },
    StaffSub: { title: 'Subcontractor', Component: ({ params }) => <Gate><StaffSub params={params} /></Gate> },
    StaffCheckIns: { title: 'Check-ins', Component: () => <Gate><StaffCheckIns /></Gate> },
    StaffSchedule: { title: 'Schedule', Component: ({ params }) => <Gate><StaffSchedule params={params} /></Gate> },
    StaffPayments: { title: 'Payments', Component: () => <Gate><StaffPayments /></Gate> },
    StaffPayouts: { title: 'Payouts', Component: () => <Gate><StaffPayouts /></Gate> },
    StaffAccounting: { title: 'Accounting', Component: ({ params }) => <Gate><StaffAccounting params={params} /></Gate> },
    StaffKpis: { title: 'Numbers', Component: ({ params }) => <Gate><StaffKpis params={params} /></Gate> },
    StaffTips: { title: 'Tips', Component: () => <Gate><StaffTips /></Gate> },
    StaffReviews: { title: 'Reviews', Component: ({ params }) => <Gate><StaffReviews params={params} /></Gate> },
    StaffApprovals: { title: 'Approvals', Component: () => <Gate><StaffApprovals /></Gate> },
    StaffPromos: { title: 'Promo codes', Component: () => <Gate><StaffPromos /></Gate> },
    StaffListings: { title: 'Listings', Component: () => <Gate><StaffListings /></Gate> },
    StaffSocial: { title: 'Social plan', Component: () => <Gate><StaffSocial /></Gate> },
    StaffIncidents: { title: 'Problems on jobs', Component: () => <Gate><StaffIncidents /></Gate> }
  },
  links: { '/staff-restore': 'StaffRestore', '/staff': 'StaffHome', '/staff/jobs': 'StaffJobs', '/staff/jobs/:id': 'StaffJob', '/staff/quotes': 'StaffQuotes', '/staff/quotes/:id': 'StaffQuote', '/staff/leads': 'StaffLeads', '/staff/leads/:id': 'StaffLead', '/staff/disputes': 'StaffDisputes', '/staff/disputes/:id': 'StaffDispute', '/staff/subcontractors': 'StaffSubs', '/staff/subcontractors/:id': 'StaffSub', '/staff/check-ins': 'StaffCheckIns', '/staff/schedule': 'StaffSchedule', '/staff/payments': 'StaffPayments', '/staff/payouts': 'StaffPayouts', '/staff/accounting': 'StaffAccounting', '/staff/kpis': 'StaffKpis', '/staff/tips': 'StaffTips', '/staff/reviews': 'StaffReviews', '/staff/approvals': 'StaffApprovals', '/staff/promos': 'StaffPromos', '/staff/listings': 'StaffListings', '/staff/social': 'StaffSocial', '/staff/incidents': 'StaffIncidents' }
};
