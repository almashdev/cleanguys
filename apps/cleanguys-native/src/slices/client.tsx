import { emptySlice, type Slice } from '../slice';
import { AccountSettings } from '../screens/client/AccountSettings';
import { ClientGuide } from '../screens/client/ClientGuide';
import { ClientHistory } from '../screens/client/ClientHistory';
import { ClientHome } from '../screens/client/ClientHome';
import { ClientInvoice } from '../screens/client/ClientInvoice';
import { ClientJob } from '../screens/client/ClientJob';
import { ClientPay } from '../screens/client/ClientPay';
import { ClientQuote } from '../screens/client/ClientQuote';
import { ClientQuoteForm } from '../screens/client/ClientQuoteForm';
import { ClientRequest } from '../screens/client/ClientRequest';
import { ClientReview } from '../screens/client/ClientReview';
import { ClientSign } from '../screens/client/ClientSign';
import { ClientTip } from '../screens/client/ClientTip';
import { ClientUpdates } from '../screens/client/ClientUpdates';
import { links } from './client-links';
import { MyRequest } from '../screens/client/MyRequest';

// The client portal: the website's account navigation as tabs (Settings is in the Account tab and the Home header), and every
// private link page as a screen that works signed out. `links` open the matching screen from emails and texts.
const tok = (C: (p: { token: string; q?: string; from?: string }) => React.ReactElement | null) => ({ params }: { params: Record<string, string> }) => C({ token: params.token ?? '', q: params.q, from: params.from });
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'client', label: 'My CleanGuys', role: 'client', tabs: [
    { id: 'home', label: 'Home', render: () => <ClientHome /> },
    { id: 'request', label: 'Quote', render: () => <ClientRequest /> },
    { id: 'history', label: 'History', render: () => <ClientHistory /> },
    { id: 'updates', label: 'Updates', render: () => <ClientUpdates /> },
    { id: 'guide', label: 'Guide', render: () => <ClientGuide /> }
  ] }],
  screens: {
    ClientHome: { title: 'Your account', Component: () => <ClientHome /> },
    ClientRequest: { title: 'Ask for a quote', Component: () => <ClientRequest /> },
    ClientHistory: { title: 'History', Component: () => <ClientHistory /> },
    ClientUpdates: { title: 'Updates', Component: () => <ClientUpdates /> },
    ClientGuide: { title: 'Guide', Component: () => <ClientGuide /> },
    AccountSettings: { title: 'Settings', Component: () => <AccountSettings /> },
    ClientJob: { title: 'Job', Component: ({ params }) => <ClientJob id={params.id ?? ''} /> },
    ClientQuoteForm: { title: 'Get a quote', Component: () => <ClientQuoteForm /> },
    MyRequest: { title: 'Your request', Component: tok((p) => <MyRequest token={p.token} />) },
    ClientQuote: { title: 'Your quote', Component: tok((p) => <ClientQuote token={p.token} />) },
    ClientSign: { title: 'Sign your agreement', Component: tok((p) => <ClientSign token={p.token} q={p.q} />) },
    ClientPay: { title: 'Pay', Component: tok((p) => <ClientPay token={p.token} />) },
    ClientInvoice: { title: 'Your invoice', Component: tok((p) => <ClientInvoice token={p.token} />) },
    ClientReview: { title: 'Review your job', Component: tok((p) => <ClientReview token={p.token} />) },
    ClientTip: { title: 'Tip your crew', Component: tok((p) => <ClientTip token={p.token} from={p.from} />) }
  },
  links
};
