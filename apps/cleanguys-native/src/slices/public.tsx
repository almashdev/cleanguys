import { emptySlice, type Slice } from '../slice';
import { AccountTab } from '../screens/AccountTab';
import { Settings } from '../screens/Settings';
import { ClientQuoteForm } from '../screens/client/ClientQuoteForm';
import { DocScreen } from '../screens/public/DocView';
import { About } from '../screens/public/About';
import { BecomeSubcontractor } from '../screens/public/BecomeSubcontractor';
import { Blog } from '../screens/public/Blog';
import { BlogPost } from '../screens/public/BlogPost';
import { Cancellation } from '../screens/public/Cancellation';
import { Careers } from '../screens/public/Careers';
import { Commercial } from '../screens/public/Commercial';
import { Contact } from '../screens/public/Contact';
import { Faq } from '../screens/public/Faq';
import { GetPage } from '../screens/public/GetPage';
import { Guide } from '../screens/public/Guide';
import { Home } from '../screens/public/Home';
import { HowItWorks } from '../screens/public/HowItWorks';
import { LinkExpired } from '../screens/public/LinkExpired';
import { Location } from '../screens/public/Location';
import { NeedAccount } from '../screens/public/NeedAccount';
import { NotFound } from '../screens/public/NotFound';
import { NotePost } from '../screens/public/NotePost';
import { Notes } from '../screens/public/Notes';
import { PartnerHome } from '../screens/public/PartnerHome';
import { PartnerPrivacy } from '../screens/public/PartnerPrivacy';
import { PartnerQuote } from '../screens/public/PartnerQuote';
import { PartnerService } from '../screens/public/PartnerService';
import { PlaceHub } from '../screens/public/PlaceHub';
import { Places } from '../screens/public/Places';
import { Privacy } from '../screens/public/Privacy';
import { QuoteRequest } from '../screens/public/QuoteRequest';
import { Search } from '../screens/public/Search';
import { ServiceDetail } from '../screens/public/ServiceDetail';
import { ServicePlace } from '../screens/public/ServicePlace';
import { Services } from '../screens/public/Services';
import { Terms } from '../screens/public/Terms';
import { Unsubscribe } from '../screens/public/Unsubscribe';
import { Answer } from '../screens/public/Answer';
import { Answers } from '../screens/public/Answers';
import { VersusPage } from '../screens/public/VersusPage';

// The public pages of the site, native (REQ-094). The public tabs are what a visitor came for: Home, Services, a quote and
// signing in; every other page is in the All tab (src/menu.ts) or opens from a link.
const screen = (title: string, Component: Slice['screens'][string]['Component']) => ({ title, Component });
export const slice: Slice = {
  ...emptySlice,
  portals: [{ id: 'public', tabs: [
    { id: 'home', label: 'Home', icon: 'home', path: '/', render: () => <DocScreen path="/" /> },
    { id: 'services', label: 'Services', icon: 'services', path: '/services', render: () => <DocScreen path="/services" /> },
    { id: 'quote', label: 'Quote', icon: 'quote', path: '/quote', render: () => <ClientQuoteForm /> },
    { id: 'account', label: 'Sign in', icon: 'user', path: '/sign-in', render: () => <AccountTab /> }
  ] }],
  screens: {
    Home: screen('CleanGuys', Home), About: screen('About', About), Services: screen('Services', Services), ServiceDetail: screen('Service', ServiceDetail), ServicePlace: screen('Service', ServicePlace),
    Location: screen('Area', Location), Commercial: screen('Commercial', Commercial), Careers: screen('Careers', Careers), Contact: screen('Contact', Contact), Faq: screen('FAQ', Faq), Answers: screen('Answers', Answers), Answer: screen('Answer', Answer),
    HowItWorks: screen('How it works', HowItWorks), Guide: screen('Client guide', Guide), Privacy: screen('Privacy', Privacy), Terms: screen('Terms', Terms), Cancellation: screen('Cancellation policy', Cancellation),
    Blog: screen('Blog', Blog), BlogPost: screen('Blog', BlogPost), Notes: screen('Notes', Notes), NotePost: screen('Notes', NotePost), Places: screen('Where we work', Places), PlaceHub: screen('Place', PlaceHub),
    GetPage: screen('Service', GetPage), VersusPage: screen('Compare services', VersusPage), BecomeSubcontractor: screen('Become a subcontractor', BecomeSubcontractor), LinkExpired: screen('Link expired', LinkExpired),
    Unsubscribe: screen('Unsubscribe', Unsubscribe), QuoteRequest: screen('Get a quote', QuoteRequest), Search: screen('Search', Search), NotFound: screen('Not found', NotFound), NeedAccount: screen('Sign in', NeedAccount),
    Areas: screen('Areas', () => <DocScreen path="/areas" />), Account: screen('Sign in', () => <AccountTab />), Settings: screen('Settings', () => <Settings />),
    PartnerHome: screen('Partner site', PartnerHome), PartnerQuote: screen('Free quote', PartnerQuote), PartnerPrivacy: screen('Privacy', PartnerPrivacy), PartnerService: screen('Service', PartnerService)
  },
  // site paths this slice opens (the client's /quote, /account and the sign-in pages belong to their own slices)
  links: {
    '/services': 'Services', '/services/:service': 'ServiceDetail', '/services/:service/:place': 'ServicePlace', '/locations/:city': 'Location', '/commercial': 'Commercial', '/about': 'About',
    '/careers': 'Careers', '/contact': 'Contact', '/faq': 'Faq', '/answers': 'Answers', '/answers/:slug': 'Answer', '/how-it-works': 'HowItWorks', '/guide': 'Guide', '/privacy': 'Privacy', '/terms': 'Terms', '/cancellation-policy': 'Cancellation',
    '/blog': 'Blog', '/blog/:slug': 'BlogPost', '/notes': 'Notes', '/notes/:slug': 'NotePost', '/in': 'Places', '/in/:place': 'PlaceHub', '/get/*': 'GetPage', '/versus/*': 'VersusPage',
    '/become-a-subcontractor': 'BecomeSubcontractor', '/link-expired': 'LinkExpired', '/unsubscribe': 'Unsubscribe', '/search': 'Search', '/areas': 'Areas',
    '/wl/:host': 'PartnerHome', '/wl/:host/quote': 'PartnerQuote', '/wl/:host/privacy': 'PartnerPrivacy', '/wl/:host/services/:slug': 'PartnerService', '/wl/:host/missing': 'NotFound'
  }
};
