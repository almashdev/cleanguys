import { emptySlice, type Slice } from '../slice';
import { CrewCalendar } from '../screens/crew/CrewCalendar';
import { CrewEarnings } from '../screens/crew/CrewEarnings';
import { CrewStatements } from '../screens/crew/CrewStatements';
import { CrewGuide } from '../screens/crew/CrewGuide';
import { CrewHome } from '../screens/crew/CrewHome';
import { CrewJob } from '../screens/crew/CrewJob';
import { CrewJobs } from '../screens/crew/CrewJobs';
import { CrewLead } from '../screens/crew/CrewLead';
import { CrewOnboarding } from '../screens/crew/CrewOnboarding';
import { CrewSettings } from '../screens/crew/CrewSettings';
import { CrewSite } from '../screens/crew/CrewSite';

// The crew slice: every /subcontractor page (src/app/subcontractor) as a native screen. Words and data come from
// /api/m/v1/crew/* (src/features/mobile/slices/crew.ts), which reads the same database functions and copy as the site.
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'crew', tabs: [
    { id: 'today', label: 'Today', icon: 'today', path: '/subcontractor', render: () => <CrewHome /> },
    { id: 'jobs', label: 'Jobs', icon: 'jobs', path: '/subcontractor/jobs', render: () => <CrewJobs /> },
    { id: 'calendar', label: 'Calendar', icon: 'calendar', path: '/subcontractor/calendar', render: () => <CrewCalendar /> },
    { id: 'earnings', label: 'Earnings', icon: 'money', path: '/subcontractor/earnings', render: () => <CrewEarnings /> }
  ] }],
  screens: {
    CrewHome: { title: 'Home', Component: () => <CrewHome /> },
    CrewJobs: { title: 'Jobs', Component: () => <CrewJobs /> },
    CrewJob: { title: 'Job', Component: ({ params }) => <CrewJob id={params.id ?? ''} /> },
    CrewEarnings: { title: 'Earnings', Component: () => <CrewEarnings /> },
    CrewStatements: { title: 'Statements', Component: () => <CrewStatements /> },
    CrewCalendar: { title: 'Calendar', Component: () => <CrewCalendar /> },
    CrewOnboarding: { title: 'Account', Component: () => <CrewOnboarding /> },
    CrewGuide: { title: 'Guide', Component: () => <CrewGuide /> },
    CrewSite: { title: 'My site', Component: () => <CrewSite /> },
    CrewLead: { title: 'Request', Component: ({ params }) => <CrewLead id={params.id ?? ''} /> },
    CrewSettings: { title: 'Settings', Component: () => <CrewSettings /> }
  },
  links: {
    '/subcontractor': 'CrewHome', '/subcontractor/jobs': 'CrewJobs', '/subcontractor/jobs/:id': 'CrewJob', '/subcontractor/earnings': 'CrewEarnings', '/subcontractor/statements': 'CrewStatements', '/subcontractor/calendar': 'CrewCalendar',
    '/subcontractor/onboarding': 'CrewOnboarding', '/subcontractor/guide': 'CrewGuide', '/subcontractor/site': 'CrewSite', '/subcontractor/site/leads/:id': 'CrewLead'
  }
};
