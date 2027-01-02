import 'server-only';
import { cache } from 'react';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { signInService } from '@/lib/supabase/service';
import { verifiedEmail } from '@/lib/identity';
import { viewNow } from '@/server/view-as';

// The signed-in client: CleanGuys' own sign-in (Supabase Auth, opened by our own email link or the Almash login). Only the verified email
// leaves here; every read and write of the client's pages goes through public.server with it, and the database
// checks each row belongs to that email. No sign-in service (a local or test run): nobody is signed in.
export const configured = () => signInService() !== null;
// While an Admin looks at an account, `email` is the key of that look and `shown` is the client's address (src/server/view-as.ts).
async function read(): Promise<{ id: string; email: string; shown: string } | null> {
  const v = await viewNow();
  if (v) return v !== 'ended' && v.kind === 'client' ? { id: v.id, email: v.who, shown: v.email ?? '' } : null;
  if (!configured()) return null;
  const { data: { user } } = await (await createClient()).auth.getUser();
  const email = verifiedEmail(user);
  return user && email ? { id: user.id, email, shown: email } : null;
}
export const clientUser = cache(read);
export const clientEmail = async (): Promise<string | null> => (await clientUser())?.email ?? null;

/** The sign-ins of accounts that were merged into a deleted one (app.client_delete_all names them). The service finds a person by email only
 *  through a link, which is made here and sent to nobody. */
export async function deleteMergedSignIns(emails: string[] | undefined): Promise<void> {
  const admin = emails?.length ? createServiceClient().auth.admin : null;
  for (const email of admin ? emails! : []) {
    const u = await admin!.generateLink({ type: 'magiclink', email }).then((r) => r.data.user, () => null);
    if (u) await admin!.deleteUser(u.id).catch(() => undefined);
  }
}
/** A crew company that deleted its account: its email-link sign-in (the older crew portal) is removed too. */
export async function deleteSignInByEmail(email: string): Promise<void> {
  if (!configured()) return;
  const admin = createServiceClient().auth.admin;
  for (let page = 1; page <= 20; page++) {
    const { data } = await admin.listUsers({ page, perPage: 1000 });
    const user = data?.users.find((u) => u.email?.toLowerCase() === email);
    if (user) { await admin.deleteUser(user.id); return; }
    if (!data || data.users.length < 1000) return;
  }
}

/** After "delete my account": the sign-in itself is removed and the session ended. */
export async function deleteClientSignIn(): Promise<void> {
  const u = await clientUser();
  if (!u || await viewNow()) return;
  await createServiceClient().auth.admin.deleteUser(u.id).catch(() => undefined);
  await (await createClient()).auth.signOut().catch(() => undefined);
}
