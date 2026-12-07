import { emptySlice, type Slice } from '../slice';
import { useGo } from '../nav';
import { CrewHomeScreen } from '../screens/CrewHome';
import { CrewJobs } from '../screens/CrewJobs';
import { CrewJob } from '../screens/CrewJob';

// Seed from the first app: the crew slice replaces these with every /subcontractor page.
const Today = () => { const go = useGo(); return <CrewHomeScreen openJob={(id) => go('CrewJob', { id })} />; };
const Jobs = () => { const go = useGo(); return <CrewJobs openJob={(id) => go('CrewJob', { id })} />; };
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'crew', label: 'Crew', role: 'crew', tabs: [{ id: 'today', label: 'Today', render: () => <Today /> }, { id: 'jobs', label: 'Jobs', render: () => <Jobs /> }] }],
  screens: { CrewJob: { title: 'Job', Component: ({ params }) => <CrewJob id={params.id ?? ''} site="https://cleanguys.ca" /> } },
  links: { '/subcontractor/jobs/:id': 'CrewJob' }
};
