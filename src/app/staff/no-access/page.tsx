import Link from 'next/link';
import { Empty, PageTitle } from '@/features/staff/ui';

export default function NoAccess() {
  return (<><PageTitle title="This page is for Admins" /><Empty>Your role does not include this page. Go back to <Link href="/staff" className="underline">your overview</Link>, or ask an Admin if you need it.</Empty></>);
}
