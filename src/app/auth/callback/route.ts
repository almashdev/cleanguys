import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { clientUser, configured } from '@/server/client';
import { crewOf } from '@/server/legacy-portal';

// The sign-in link from the email lands here, on our own domain (before: it sent people to another site). A link that did
// not work goes back to the sign-in page, which says why and what to do.
export async function GET(request: NextRequest) {
  const code = new URL(request.url).searchParams.get('code');
  const failed = code && configured() ? (await (await createClient()).auth.exchangeCodeForSession(code)).error : true;
  // a link opened a second time by a person who is signed in already just opens the portal
  const to = failed && !(await clientUser()) ? '/account/login?link=old' : (await crewOf().catch(() => null)) ? '/fleet' : '/account';
  return NextResponse.redirect(new URL(to, request.url));
}
