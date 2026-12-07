import { emptySlice, type Slice } from '../slice';
import { FleetAccount } from '../screens/fleet/FleetAccount';
import { FleetEarnings } from '../screens/fleet/FleetEarnings';
import { FleetHome } from '../screens/fleet/FleetHome';
import { FleetJob } from '../screens/fleet/FleetJob';
import { FleetJobs } from '../screens/fleet/FleetJobs';
import { fleetAuth } from '../screens/fleet/FleetSignIn';

// The fleet portal (site /fleet/**): the sidebar's four pages are the tabs; a job and the account open as screens.
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'fleet', label: 'Fleet', role: 'fleet', tabs: [
    { id: 'dashboard', label: 'Dashboard', render: () => <FleetHome /> },
    { id: 'jobs', label: 'Jobs', render: () => <FleetJobs /> },
    { id: 'earnings', label: 'Earnings', render: () => <FleetEarnings /> },
    { id: 'account', label: 'Account', render: () => <FleetAccount /> }
  ] }],
  auth: [fleetAuth],
  screens: {
    FleetJob: { title: 'Job', Component: FleetJob },
    FleetAccount: { title: 'Account', Component: FleetAccount }
  },
  links: { '/fleet/jobs/:id': 'FleetJob', '/fleet/account': 'FleetAccount' }
};
