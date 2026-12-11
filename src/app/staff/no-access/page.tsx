import Link from 'next/link';
import { COPY } from '@/features/staff-ops/copy';
import { Empty, PageTitle } from '@/features/staff/ui';

export default function NoAccess() {
  return (<><PageTitle title={COPY.noAccess.title} /><Empty>Your role does not include this page. Go back to <Link href="/staff" className="underline">your overview</Link>, or ask an Admin if you need it.</Empty></>);
}
