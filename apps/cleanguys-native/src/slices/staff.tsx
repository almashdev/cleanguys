import type { ReactNode } from 'react';
import { emptySlice, stillIn, type AuthMethod, type Slice } from '../slice';
import { StaffSignIn } from '../screens/staff/StaffSignIn';
import { StaffRestore } from '../screens/staff/StaffRestore';
import { StaffSettings } from '../screens/staff/StaffSettings';
import { StaffHome } from '../screens/staff/StaffHome';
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
import { StaffGiftCards } from '../screens/staff/StaffGiftCards';
import { StaffReferrals } from '../screens/staff/StaffReferrals';
import { StaffCrewLeads } from '../screens/staff/StaffCrewLeads';
import { StaffInvoices } from '../screens/staff/StaffInvoices';
import { StaffStatements } from '../screens/staff/StaffStatements';
import { StaffExpenses } from '../screens/staff/StaffExpenses';
import { StaffIncidents } from '../screens/staff/StaffIncidents';
import { StaffTodos } from '../screens/staff-ops/StaffTodos';
import { StaffInbox } from '../screens/staff-ops/StaffInbox';
import { staff, useMe } from '../screens/staff/parts';

// The staff slice: sign-in through the Almash hub with the second step, the Staff portal (its role's
// everyday pages as tabs, every other page the role may open in the All tab) and its pages. A suspended person sees only the restore request, as on the site.
const Gate = ({ children }: { children: ReactNode }) => { const me = useMe(); return me?.suspended ? <StaffRestore /> : <>{children}</>; };
const auth: AuthMethod = { role: 'staff', label: 'Staff', blurb: 'CleanGuys staff: sign in with Almash and your second step.', Component: StaffSignIn, probe: async () => stillIn(await staff.me()) };

export const slice: Slice = {
  ...emptySlice,
  auth: [auth],
  // the first four a role may see are its tabs: the everyday page of each role comes first
  portals: [{ id: 'staff', tabs: [
    { id: 'overview', label: 'Overview', icon: 'home', path: '/staff', render: () => <Gate><StaffHome /></Gate> },
    { id: 'leads', label: 'Leads', icon: 'user', path: '/staff/leads', fns: ['sales'], render: () => <Gate><StaffLeads /></Gate> },
    { id: 'quotes', label: 'Quotes', icon: 'quote', path: '/staff/quotes', fns: ['sales'], render: () => <Gate><StaffQuotes /></Gate> },
    { id: 'payments', label: 'Payments', icon: 'money', path: '/staff/payments', fns: ['finance'], render: () => <Gate><StaffPayments /></Gate> },
    { id: 'payouts', label: 'Payouts', icon: 'crew', path: '/staff/payouts', fns: ['finance'], render: () => <Gate><StaffPayouts /></Gate> },
    { id: 'jobs', label: 'Jobs', icon: 'jobs', path: '/staff/jobs', fns: ['admin', 'dispatch'], render: () => <Gate><StaffJobs /></Gate> },
    { id: 'schedule', label: 'Schedule', icon: 'calendar', path: '/staff/schedule', fns: ['dispatch'], render: () => <Gate><StaffSchedule params={{}} /></Gate> },
    { id: 'todos', label: 'To do', icon: 'todo', path: '/staff/todos', render: () => <Gate><StaffTodos /></Gate> },
    { id: 'inbox', label: 'Inbox', icon: 'mail', path: '/staff/inbox', fns: ['admin'], render: () => <Gate><StaffInbox params={{}} /></Gate> }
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
    StaffInvoices: { title: 'Invoices', Component: ({ params }) => <Gate><StaffInvoices params={params} /></Gate> },
    StaffStatements: { title: 'Company statements', Component: ({ params }) => <Gate><StaffStatements params={params} /></Gate> },
    StaffExpenses: { title: 'Expenses', Component: ({ params }) => <Gate><StaffExpenses params={params} /></Gate> },
    StaffAccounting: { title: 'Accounting', Component: ({ params }) => <Gate><StaffAccounting params={params} /></Gate> },
    StaffKpis: { title: 'Numbers', Component: ({ params }) => <Gate><StaffKpis params={params} /></Gate> },
    StaffTips: { title: 'Tips', Component: () => <Gate><StaffTips /></Gate> },
    StaffReviews: { title: 'Reviews', Component: ({ params }) => <Gate><StaffReviews params={params} /></Gate> },
    StaffApprovals: { title: 'Approvals', Component: () => <Gate><StaffApprovals /></Gate> },
    StaffPromos: { title: 'Promo codes', Component: () => <Gate><StaffPromos /></Gate> },
    StaffListings: { title: 'Listings', Component: () => <Gate><StaffListings /></Gate> },
    StaffSocial: { title: 'Social plan', Component: () => <Gate><StaffSocial /></Gate> },
    StaffIncidents: { title: 'Problems on jobs', Component: () => <Gate><StaffIncidents /></Gate> },
    StaffReferrals: { title: 'Referral partners', Component: ({ params }) => <Gate><StaffReferrals params={params} /></Gate> },
    StaffCrewLeads: { title: 'Crew companies to call', Component: ({ params }) => <Gate><StaffCrewLeads params={params} /></Gate> },
    StaffGiftCards: { title: 'Gift cards', Component: ({ params }) => <Gate><StaffGiftCards params={params} /></Gate> }
  },
  links: { '/staff-restore': 'StaffRestore', '/staff': 'StaffHome', '/staff/jobs': 'StaffJobs', '/staff/jobs/:id': 'StaffJob', '/staff/quotes': 'StaffQuotes', '/staff/quotes/:id': 'StaffQuote', '/staff/leads': 'StaffLeads', '/staff/leads/:id': 'StaffLead', '/staff/disputes': 'StaffDisputes', '/staff/disputes/:id': 'StaffDispute', '/staff/subcontractors': 'StaffSubs', '/staff/subcontractors/:id': 'StaffSub', '/staff/check-ins': 'StaffCheckIns', '/staff/schedule': 'StaffSchedule', '/staff/payments': 'StaffPayments', '/staff/payouts': 'StaffPayouts', '/staff/invoices': 'StaffInvoices', '/staff/statements': 'StaffStatements', '/staff/expenses': 'StaffExpenses', '/staff/accounting': 'StaffAccounting', '/staff/kpis': 'StaffKpis', '/staff/tips': 'StaffTips', '/staff/reviews': 'StaffReviews', '/staff/approvals': 'StaffApprovals', '/staff/promos': 'StaffPromos', '/staff/listings': 'StaffListings', '/staff/social': 'StaffSocial', '/staff/incidents': 'StaffIncidents', '/staff/referrals': 'StaffReferrals', '/staff/crew-leads': 'StaffCrewLeads', '/staff/gift-cards': 'StaffGiftCards' }
};
