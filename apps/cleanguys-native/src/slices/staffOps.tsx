import type { ReactNode } from 'react';
import { emptySlice, type Slice } from '../slice';
import { StaffRestore } from '../screens/staff/StaffRestore';
import { useMe } from '../screens/staff/parts';
import { StaffUnanswered } from '../screens/staff-ops/StaffUnanswered';
import { StaffAgents } from '../screens/staff-ops/StaffAgents';
import { StaffBugReports } from '../screens/staff-ops/StaffBugReports';
import { StaffNoAccess } from '../screens/staff-ops/StaffNoAccess';
import { StaffDocument } from '../screens/staff-ops/StaffDocument';
import { StaffDocuments } from '../screens/staff-ops/StaffDocuments';
import { StaffSupplierPrices } from '../screens/staff-ops/StaffSupplierPrices';
import { StaffCompanyDocuments } from '../screens/staff-ops/StaffCompanyDocuments';
import { StaffSeo } from '../screens/staff-ops/StaffSeo';
import { StaffInbox } from '../screens/staff-ops/StaffInbox';
import { StaffHistory } from '../screens/staff-ops/StaffHistory';
import { StaffAside } from '../screens/staff-ops/StaffAside';
import { StaffWorkChats } from '../screens/staff-ops/StaffWorkChats';
import { StaffChat } from '../screens/staff-ops/StaffChat';
import { StaffTodos } from '../screens/staff-ops/StaffTodos';
import { StaffDataChecks } from '../screens/staff-ops/StaffDataChecks';
import { StaffSearch } from '../screens/staff-ops/StaffSearch';
import { StaffGames } from '../screens/staff-ops/StaffGames';
import { StaffGuide } from '../screens/staff-ops/StaffGuide';
import { StaffLive } from '../screens/staff-ops/StaffLive';
import { StaffAlerts } from '../screens/staff-ops/StaffAlerts';
import { StaffAcademy } from '../screens/staff-ops/StaffAcademy';
import { StaffAcademySection } from '../screens/staff-ops/StaffAcademySection';
import { StaffVisitors } from '../screens/staff-ops/StaffVisitors';

// The staff slice's second half: the pages every staff role works from beyond jobs and money (unanswered, inbox, live
// chat, To do, alerts, live, visitors, search, data checks, work chats, prize games, SEO, company documents, bug reports,
// guide, academy). They open from the All tab and from links. A suspended person sees only
// the restore request, as on the site.
const Gate = ({ children }: { children: ReactNode }) => { const me = useMe(); return me?.suspended ? <StaffRestore /> : <>{children}</>; };
const g = (C: (p: { params: Record<string, string> }) => ReactNode) => ({ params }: { params: Record<string, string> }) => <Gate>{C({ params })}</Gate>;

export const slice: Slice = {
  ...emptySlice,
  screens: {
    StaffUnanswered: { title: 'Unanswered', Component: g(() => <StaffUnanswered />) },
    StaffAgents: { title: 'Agents', Component: g(() => <StaffAgents />) },
    StaffBugReports: { title: 'Bug reports', Component: g((p) => <StaffBugReports {...p} />) },
    StaffNoAccess: { title: 'No access', Component: g(() => <StaffNoAccess />) },
    StaffSupplierPrices: { title: 'Supplier prices', Component: g(() => <StaffSupplierPrices />) },
    StaffDocuments: { title: 'Documents to sign', Component: g(() => <StaffDocuments />) },
    StaffDocument: { title: 'Document to sign', Component: g((p) => <StaffDocument {...p} />) },
    StaffCompanyDocuments: { title: 'Company documents', Component: g(() => <StaffCompanyDocuments />) },
    StaffSeo: { title: 'SEO', Component: g(() => <StaffSeo />) },
    StaffInbox: { title: 'Inbox', Component: g((p) => <StaffInbox {...p} />) },
    StaffHistory: { title: 'History', Component: g((p) => <StaffHistory {...p} />) },
    StaffAside: { title: 'Set aside', Component: g(() => <StaffAside />) },
    StaffWorkChats: { title: 'Work chats', Component: g(() => <StaffWorkChats />) },
    StaffChat: { title: 'Live chat', Component: g((p) => <StaffChat {...p} />) },
    StaffTodos: { title: 'To do', Component: g(() => <StaffTodos />) },
    StaffDataChecks: { title: 'Data checks', Component: g(() => <StaffDataChecks />) },
    StaffSearch: { title: 'Search', Component: g((p) => <StaffSearch {...p} />) },
    StaffGames: { title: 'Prize games', Component: g(() => <StaffGames />) },
    StaffGuide: { title: 'Guide', Component: g((p) => <StaffGuide {...p} />) },
    StaffLive: { title: 'Live', Component: g(() => <StaffLive />) },
    StaffAlerts: { title: 'Alerts', Component: g(() => <StaffAlerts />) },
    StaffAcademy: { title: 'Academy', Component: g(() => <StaffAcademy />) },
    StaffAcademySection: { title: 'Academy', Component: g((p) => <StaffAcademySection {...p} />) },
    StaffVisitors: { title: 'Visitors', Component: g((p) => <StaffVisitors {...p} />) }
  },
  links: {
    '/staff/unanswered': 'StaffUnanswered', '/staff/agents': 'StaffAgents', '/staff/bug-reports': 'StaffBugReports', '/staff/no-access': 'StaffNoAccess', '/staff/company-documents': 'StaffCompanyDocuments', '/staff/documents': 'StaffDocuments', '/staff/supplier-prices': 'StaffSupplierPrices', '/staff/documents/:id': 'StaffDocument', '/staff/seo': 'StaffSeo',
    '/staff/inbox': 'StaffInbox', '/staff/messages': 'StaffInbox', '/staff/work-chats': 'StaffWorkChats', '/staff/chat': 'StaffChat', '/staff/todos': 'StaffTodos', '/staff/data-checks': 'StaffDataChecks', '/staff/search': 'StaffSearch',
    '/staff/games': 'StaffGames', '/staff/guide': 'StaffGuide', '/staff/live': 'StaffLive', '/staff/alerts': 'StaffAlerts', '/staff/academy': 'StaffAcademy', '/staff/academy/:slug': 'StaffAcademySection', '/staff/visitors': 'StaffVisitors'
  }
};
