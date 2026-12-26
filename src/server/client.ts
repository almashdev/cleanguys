import 'server-only';
import { cache } from 'react';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { signInService } from '@/lib/supabase/service';
import { verifiedEmail } from '@/lib/identity';

// The signed-in client: CleanGuys' own sign-in (Supabase Auth, opened by our own email link or the Almash login). Only the verified email
// leaves here; every read and write of the client's pages goes through public.server with it, and the database
// checks each row belongs to that email. No sign-in service (a local or test run): nobody is signed in.
export const configured = () => signInService() !== null;
async function read(): Promise<{ id: string; email: string } | null> {
  if (!configured()) return null;
  const { data: { user } } = await (await createClient()).auth.getUser();
  const email = verifiedEmail(user);
  return user && email ? { id: user.id, email } : null;
}
export const clientUser = cache(read);
export const clientEmail = async (): Promise<string | null> => (await clientUser())?.email ?? null;

/** After "delete my account": the sign-in itself is removed and the session ended. */
export async function deleteClientSignIn(): Promise<void> {
  const u = await clientUser();
  if (!u) return;
  await createServiceClient().auth.admin.deleteUser(u.id).catch(() => undefined);
  await (await createClient()).auth.signOut().catch(() => undefined);
}
