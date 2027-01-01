import Link from 'next/link';
import { Empty, PageTitle } from '@/features/staff/ui';

export const metadata = { title: 'Not found' };
// A record that is gone or a mistyped address inside the portal: the menu stays, and the way back is the first page.
export default function NotFound() { return (<><PageTitle title="We could not find that" sub="The record may be removed, or the address is mistyped." /><Empty>Pick a page in the menu, or search for it by name or number. <Link href="/staff" className="underline">Back to your first page</Link></Empty></>); }
