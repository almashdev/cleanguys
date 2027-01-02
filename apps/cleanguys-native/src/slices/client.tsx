import { emptySlice, type Slice } from '../slice';
import { AccountSettings } from '../screens/client/AccountSettings';
import { ClientDocuments } from '../screens/client/ClientDocuments';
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
import { GiftCards } from '../screens/client/GiftCards';
import { MyReferrals } from '../screens/client/MyReferrals';
import { CallBook } from '../screens/client/CallBook';
import { MyRequest } from '../screens/client/MyRequest';

// The client portal: the website's account navigation as tabs (the guide and the details are in the All tab), and every
// private link page as a screen that works signed out. `links` open the matching screen from emails and texts.
const tok = (C: (p: { token: string; q?: string; from?: string }) => React.ReactElement | null) => ({ params }: { params: Record<string, string> }) => C({ token: params.token ?? '', q: params.q, from: params.from });
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'client', tabs: [
    { id: 'home', label: 'Home', icon: 'home', path: '/account', render: () => <ClientHome /> },
    { id: 'history', label: 'History', icon: 'history', path: '/account/history', render: () => <ClientHistory /> },
    { id: 'request', label: 'Quote', icon: 'quote', path: '/account/request', render: () => <ClientRequest /> },
    { id: 'updates', label: 'Updates', icon: 'bell', path: '/account/notifications', render: () => <ClientUpdates /> }
  ] }],
  screens: {
    ClientHome: { title: 'Your account', Component: () => <ClientHome /> },
    ClientRequest: { title: 'Ask for a quote', Component: () => <ClientRequest /> },
    ClientHistory: { title: 'History', Component: () => <ClientHistory /> },
    ClientUpdates: { title: 'Updates', Component: () => <ClientUpdates /> },
    ClientGuide: { title: 'Guide', Component: () => <ClientGuide /> },
    AccountSettings: { title: 'Settings', Component: () => <AccountSettings /> },
    ClientJob: { title: 'Job', Component: ({ params }) => <ClientJob id={params.id ?? ''} /> },
    ClientQuoteForm: { title: 'Get a quote', Component: ({ params }) => <ClientQuoteForm q={params} /> },
    ClientDocuments: { title: 'Your documents', Component: () => <ClientDocuments /> },
    GiftCards: { title: 'Gift cards', Component: () => <GiftCards /> },
    MyReferrals: { title: 'Your referrals', Component: tok((p) => <MyReferrals token={p.token} />) },
    CallBook: { title: 'Your call', Component: tok((p) => <CallBook token={p.token} />) },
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
