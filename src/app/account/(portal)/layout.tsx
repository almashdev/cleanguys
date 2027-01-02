import { redirect } from 'next/navigation';
import { ClientGuide } from '@/features/guide-me/Help';
import { PortalFrame } from '@/features/portal/PortalFrame';
import { SignOutButton } from '@/features/portal/SignOutButton';
import { Tray } from '@/features/uploads/Tray';
import { server } from '@/lib/db';
import { LookBanner } from '@/features/view-as/Banner';
import { clientUser } from '@/server/client';
import { viewNow } from '@/server/view-as';

const MENU = [['/account', 'Home'], ['/account/request', 'Get a quote'], ['/account/history', 'History'], ['/account/documents', 'Documents'], ['/account/notifications', 'Updates'], ['/account/guide', 'Guide'], ['/account/settings', 'Settings']] as const;
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const look = await viewNow();
  if (look === 'ended') redirect('/staff/view-as');
  const [u, shop] = await Promise.all([clientUser(), server<{ shown: boolean }>('gift_shop').catch(() => null)]);
  if (!u) redirect('/account/login');
  return (
    <PortalFrame portal="Your account" home="/account" who={u.shown} notice={<LookBanner />} width="narrow" tabs={['/account', '/account/request', '/account/history', '/account/documents']}
      groups={[{ title: 'Pages', items: [...MENU.map(([href, label]) => ({ href, label })), ...(shop?.shown ? [{ href: '/gift-cards', label: 'Gift cards' }] : [])] }]}
      tools={look ? null : <ClientGuide />} signOut={look ? null : <SignOutButton to="/account/login" side="client" />}>{children}{look ? null : <Tray side="client" user={u.id} />}</PortalFrame>
  );
}
