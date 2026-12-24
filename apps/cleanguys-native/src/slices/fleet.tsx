import { emptySlice, type Slice } from '../slice';
import { FleetAccount } from '../screens/fleet/FleetAccount';
import { FleetEarnings } from '../screens/fleet/FleetEarnings';
import { FleetHome } from '../screens/fleet/FleetHome';
import { FleetJob } from '../screens/fleet/FleetJob';
import { FleetJobs } from '../screens/fleet/FleetJobs';
import { fleetAuth } from '../screens/fleet/FleetSignIn';

// The fleet portal (site /fleet/**): the sidebar's pages are the tabs; a job and the account open as screens.
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'fleet', tabs: [
    { id: 'dashboard', label: 'Home', icon: 'home', path: '/fleet', render: () => <FleetHome /> },
    { id: 'jobs', label: 'Jobs', icon: 'jobs', path: '/fleet/jobs', render: () => <FleetJobs /> },
    { id: 'earnings', label: 'Earnings', icon: 'money', path: '/fleet/earnings', render: () => <FleetEarnings /> }
  ] }],
  auth: [fleetAuth],
  screens: {
    FleetHome: { title: 'Home', Component: FleetHome }, FleetJobs: { title: 'Jobs', Component: FleetJobs }, FleetEarnings: { title: 'Earnings', Component: FleetEarnings },
    FleetJob: { title: 'Job', Component: FleetJob },
    FleetAccount: { title: 'Account', Component: FleetAccount }
  },
  links: { '/fleet': 'FleetHome', '/fleet/jobs': 'FleetJobs', '/fleet/earnings': 'FleetEarnings', '/fleet/jobs/:id': 'FleetJob', '/fleet/account': 'FleetAccount' }
};
