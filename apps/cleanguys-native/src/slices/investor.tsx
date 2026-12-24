import { emptySlice, type Slice } from '../slice';
import { InvestorDocuments } from '../screens/investor/InvestorDocuments';
import { InvestorHome } from '../screens/investor/InvestorHome';
import { investorAuth } from '../screens/investor/InvestorSignIn';
import { InvestorSettings } from '../screens/investor/InvestorSettings';
import { InvestorUpdates } from '../screens/investor/InvestorUpdates';

// The investor portal (site /investor/**): Dashboard, Documents and Updates are the tabs, as on the site's menu.
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'investor', tabs: [
    { id: 'home', label: 'Home', icon: 'home', path: '/investor', render: () => <InvestorHome /> },
    { id: 'documents', label: 'Documents', icon: 'folder', path: '/investor/documents', render: () => <InvestorDocuments /> },
    { id: 'updates', label: 'Updates', icon: 'bell', path: '/investor/updates', render: () => <InvestorUpdates /> }
  ] }],
  auth: [investorAuth],
  screens: {
    InvestorHome: { title: 'Home', Component: InvestorHome },
    InvestorDocuments: { title: 'Documents', Component: InvestorDocuments },
    InvestorUpdates: { title: 'Updates', Component: InvestorUpdates },
    InvestorSettings: { title: 'Investor portal', Component: InvestorSettings }
  },
  links: { '/investor': 'InvestorHome', '/investor/documents': 'InvestorDocuments', '/investor/updates': 'InvestorUpdates' }
};
