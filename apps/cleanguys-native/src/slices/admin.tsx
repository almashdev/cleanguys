import { emptySlice, type Slice } from '../slice';
import { AdminHome } from '../screens/admin/AdminHome';
import { AdminJobs } from '../screens/admin/AdminJobs';
import { AdminJob } from '../screens/admin/AdminJob';
import { AdminCustomers } from '../screens/admin/AdminCustomers';
import { AdminMerge } from '../screens/admin/AdminMerge';
import { AdminFinancials } from '../screens/admin/AdminFinancials';
import { AdminFleets } from '../screens/admin/AdminFleets';
import { AdminInvoices } from '../screens/admin/AdminInvoices';
import { AdminServices } from '../screens/admin/AdminServices';
import { AdminAudit } from '../screens/admin/AdminAudit';
import { AdminLogs } from '../screens/admin/AdminLogs';
import { AdminPayouts } from '../screens/admin/AdminPayouts';
import { AdminSettings } from '../screens/admin/AdminSettings';
import { AdminSites } from '../screens/admin/AdminSites';
import { AdminStaffAccess } from '../screens/admin/AdminStaffAccess';
import { AdminSelfHealing } from '../screens/admin/AdminSelfHealing';
import { AdminFiles } from '../screens/admin/AdminFiles';
import { AdminReplyChannels } from '../screens/admin/AdminReplyChannels';
import { AdminLens } from '../screens/admin/AdminLens';
import { AdminAcademy } from '../screens/admin/AdminAcademy';
import { AdminDeck } from '../screens/admin/AdminDeck';
import { AdminAgreements } from '../screens/admin/AdminAgreements';
import { AdminOutreach } from '../screens/admin/AdminOutreach';
import { AdminInvestors } from '../screens/admin/AdminInvestors';

// The Admin slice (site: /admin/**): the Admin pages for a staff member signed in as Admin (the staff slice's sign-in),
// opened from the All tab. Every read and action is checked for an Admin on the server.
export const slice: Slice = {
  ...emptySlice,
  screens: {
    AdminHome: { title: 'Dashboard', Component: () => <AdminHome /> },
    AdminJobs: { title: 'Jobs', Component: ({ params }) => <AdminJobs params={params} /> },
    AdminJob: { title: 'Job', Component: ({ params }) => <AdminJob params={params} /> },
    AdminCustomers: { title: 'Customers', Component: () => <AdminCustomers /> },
    AdminMerge: { title: 'Merge accounts', Component: () => <AdminMerge /> },
    AdminFinancials: { title: 'Financials', Component: () => <AdminFinancials /> },
    AdminFleets: { title: 'Old crew list', Component: () => <AdminFleets /> },
    AdminInvoices: { title: 'Invoices', Component: () => <AdminInvoices /> },
    AdminServices: { title: 'Services', Component: () => <AdminServices /> },
    AdminAudit: { title: 'Audit', Component: ({ params }) => <AdminAudit params={params} /> },
    AdminLogs: { title: 'Logs', Component: () => <AdminLogs /> },
    AdminPayouts: { title: 'Payouts to banks', Component: () => <AdminPayouts /> },
    AdminSettings: { title: 'Settings', Component: () => <AdminSettings /> },
    AdminSites: { title: 'Partner sites', Component: () => <AdminSites /> },
    AdminStaffAccess: { title: 'Staff access', Component: () => <AdminStaffAccess /> },
    AdminSelfHealing: { title: 'Self-healing', Component: () => <AdminSelfHealing /> },
    AdminFiles: { title: 'Files kept', Component: () => <AdminFiles /> },
    AdminReplyChannels: { title: 'Reply channels', Component: () => <AdminReplyChannels /> },
    AdminLens: { title: 'Lens', Component: () => <AdminLens /> },
    AdminAcademy: { title: 'Academy setup', Component: () => <AdminAcademy /> },
    AdminDeck: { title: 'Investor deck', Component: () => <AdminDeck /> },
    AdminAgreements: { title: 'Agreements', Component: ({ params }) => <AdminAgreements params={params} /> },
    AdminOutreach: { title: 'Write to new crew companies', Component: () => <AdminOutreach /> },
    AdminInvestors: { title: 'Investors', Component: () => <AdminInvestors /> }
  },
  links: {
    '/admin': 'AdminHome', '/admin/jobs': 'AdminJobs', '/admin/jobs/:id': 'AdminJob', '/admin/quotes': 'StaffQuotes', '/admin/customers': 'AdminCustomers', '/admin/merge': 'AdminMerge',
    '/admin/financials': 'AdminFinancials', '/admin/fleets': 'AdminFleets', '/admin/invoices': 'AdminInvoices', '/admin/services': 'AdminServices',
    '/admin/audit': 'AdminAudit', '/admin/logs': 'AdminLogs', '/admin/payouts': 'AdminPayouts', '/admin/settings': 'AdminSettings', '/admin/sites': 'AdminSites', '/admin/agreements': 'AdminAgreements',
    '/admin/staff-access': 'AdminStaffAccess', '/admin/self-healing': 'AdminSelfHealing', '/admin/reply-channels': 'AdminReplyChannels', '/admin/files': 'AdminFiles', '/admin/lens': 'AdminLens', '/admin/agents': 'StaffAgents', '/admin/academy': 'AdminAcademy', '/admin/deck': 'AdminDeck', '/admin/investors': 'AdminInvestors'
  }
};
