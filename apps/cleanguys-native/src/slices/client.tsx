import { emptySlice, type Slice } from '../slice';
import { useGo } from '../nav';
import { Book } from '../screens/Book';
import { Jobs } from '../screens/Jobs';
import { Job } from '../screens/Job';

// Seed from the first app: the client slice replaces these with every /account, /quote, /q, /pay, /invoice page.
const QuoteTab = () => { const go = useGo(); return <Book meta={null} done={() => go('Job')} />; };
const JobsTab = () => { const go = useGo(); return <Jobs openJob={(id) => go('Job', { id })} openSite={() => {}} />; };
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'client', label: 'My CleanGuys', role: 'client', tabs: [{ id: 'quote', label: 'Get a quote', render: () => <QuoteTab /> }, { id: 'jobs', label: 'My jobs', render: () => <JobsTab /> }] }],
  screens: { Job: { title: 'Job', Component: ({ params }) => <Job id={params.id ?? ''} /> } },
  links: { '/account/jobs/:id': 'Job' }
};
