import type { ReactNode } from 'react';
import { emptySlice, type AuthMethod, type Slice } from '../slice';
import { StaffSignIn } from '../screens/staff/StaffSignIn';
import { StaffRestore } from '../screens/staff/StaffRestore';
import { StaffSettings } from '../screens/staff/StaffSettings';
import { StaffHome } from '../screens/staff/StaffHome';
import { StaffMenu } from '../screens/staff/StaffMenu';
import { staff, useMe } from '../screens/staff/parts';

// The staff slice: sign-in through the Almash hub with the second step, the Staff portal (Overview and the menu of every
// staff page the role may open) and its pages. A suspended person sees only the restore request, as on the site.
const Gate = ({ children }: { children: ReactNode }) => { const me = useMe(); return me?.suspended ? <StaffRestore /> : <>{children}</>; };
const auth: AuthMethod = { role: 'staff', label: 'Staff', blurb: 'CleanGuys staff: sign in with Almash and your second step.', Component: StaffSignIn, probe: async () => (await staff.me()).ok };

export const slice: Slice = {
  ...emptySlice,
  auth: [auth],
  portals: [{ id: 'staff', label: 'Staff', role: 'staff', tabs: [
    { id: 'overview', label: 'Overview', render: () => <Gate><StaffHome /></Gate> },
    { id: 'more', label: 'More', render: () => <Gate><StaffMenu /></Gate> }
  ] }],
  screens: {
    StaffSignIn: { title: 'Sign in', Component: () => <StaffSignIn onDone={() => {}} /> },
    StaffRestore: { title: 'Your access', Component: () => <StaffRestore /> },
    StaffSettings: { title: 'Your sign-in', Component: () => <StaffSettings /> },
    StaffHome: { title: 'Overview', Component: () => <Gate><StaffHome /></Gate> }
  },
  links: { '/staff-restore': 'StaffRestore', '/staff': 'StaffHome' }
};
