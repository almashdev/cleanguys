'use server';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { wantedPage } from '@/features/client/sign-in';
import { env } from '@/lib/env';
import { normEmail } from '@/lib/identity';
import { server, showable } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';
import { openClient } from '@/server/almash-login';
import { configured } from '@/server/client';
import { crewOf } from '@/server/legacy-portal';
import { isHuman } from '@/server/human';
import { rateKey } from '@/server/request';
import { newToken, tokenHash } from '@/server/sub';

// The sign-in of clients and of the older crew portal: our own one-use link by email (app.client_login), then the session of the
// sign-in service, opened on this server for the address the link was sent to. No password, and no call from the browser.
export interface LoginState { ok: boolean; message: string }
const OFF = 'Sign-in is not available right now. Try again in a few minutes, or call us.';
const str = (f: FormData, k: string, n: number) => String(f.get(k) ?? '').trim().slice(0, n);

export async function sendClientLink(_: LoginState, f: FormData): Promise<LoginState> {
  if (!configured()) return { ok: false, message: OFF };
  const h = await headers();
  if (!(await isHuman(str(f, 'turnstile', 2048), h))) return { ok: false, message: 'We could not confirm the security check. Reload the page and try again.' };
  const email = normEmail(str(f, 'email', 254)), next = wantedPage(f.get('next')), token = newToken();
  try {
    await server('client_login_begin', { email, token_sha256: tokenHash(token), link: `${env.siteOrigin}/account/login/link${next ? `?next=${encodeURIComponent(next)}` : ''}#${token}`, rate_key: await rateKey(h) });
  } catch (e) { return { ok: false, message: showable(e) }; }
  return { ok: true, message: email };
}

/** The link opens a page with one button: a mail scanner that opens the link never uses it up. */
export async function finishClientLink(_: LoginState, f: FormData): Promise<LoginState> {
  if (!configured()) return { ok: false, message: OFF };
  let email: string;
  try { email = (await server<{ email: string }>('client_login_finish', { token_sha256: tokenHash(str(f, 'token', 80)) })).email; } catch (e) { return { ok: false, message: showable(e) }; }
  const opened = await openClient(email);
  if (!opened.ok) return { ok: false, message: opened.reason === 'closed' ? 'This account is closed. Call us if that is not right.' : `${OFF} You need a new link for it.` };
  redirect(wantedPage(f.get('next')) ?? ((await crewOf().catch(() => null)) ? '/fleet' : '/account'));
}

/** Ends the sign-in on this browser only: the person's phone app stays signed in. */
export async function signOutClient(to: '/account/login' | '/fleet/login'): Promise<void> {
  if (configured()) await (await createClient()).auth.signOut({ scope: 'local' }).catch(() => undefined);
  // the session leaves this browser also when the sign-in service does not answer
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (/^sb-.+-auth-token/.test(name)) jar.delete(name);
  redirect(to === '/fleet/login' ? to : '/account/login');
}
