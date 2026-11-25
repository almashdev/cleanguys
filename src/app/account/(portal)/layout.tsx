import { redirect } from 'next/navigation';
import CustomerNav from '@/components/customer/nav';
import { clientUser } from '@/server/client';
import { ClientGuide } from '@/features/guide-me/Help';

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const u = await clientUser();
  if (!u) redirect('/account/login');
  return (
    <div className="min-h-screen bg-gray-50">
      <CustomerNav userEmail={u.email} />
      <main className="mx-auto max-w-3xl px-4 py-6"><div className="mb-3 flex justify-end"><ClientGuide /></div>{children}</main>
    </div>
  );
}
