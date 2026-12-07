import { emptySlice, type Slice } from '../slice';
import { InvestorDocuments } from '../screens/investor/InvestorDocuments';
import { InvestorHome } from '../screens/investor/InvestorHome';
import { investorAuth } from '../screens/investor/InvestorSignIn';
import { InvestorSettings } from '../screens/investor/InvestorSettings';
import { InvestorUpdates } from '../screens/investor/InvestorUpdates';

// The investor portal (site /investor/**): Dashboard, Documents and Updates are the tabs, as on the site's menu.
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'investor', label: 'Investor', role: 'investor', tabs: [
    { id: 'home', label: 'Dashboard', render: () => <InvestorHome /> },
    { id: 'documents', label: 'Documents', render: () => <InvestorDocuments /> },
    { id: 'updates', label: 'Updates', render: () => <InvestorUpdates /> },
    { id: 'account', label: 'Account', render: () => <InvestorSettings /> }
  ] }],
  auth: [investorAuth],
  screens: {
    InvestorDocuments: { title: 'Documents', Component: InvestorDocuments },
    InvestorUpdates: { title: 'Updates', Component: InvestorUpdates },
    InvestorSettings: { title: 'Investor portal', Component: InvestorSettings }
  },
  links: { '/investor/documents': 'InvestorDocuments', '/investor/updates': 'InvestorUpdates' }
};
