import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { crewOf } from '@/server/legacy-portal'

// The sign-in link from the email lands here, on our own domain (before: it sent people to another site).
export async function GET(request: NextRequest) {
  const code = new URL(request.url).searchParams.get('code')
  if (code) {
    const supabase = await createClient()
    await supabase.auth.exchangeCodeForSession(code)
  }
  const crew = await crewOf().catch(() => null)
  return NextResponse.redirect(new URL(crew ? '/fleet' : '/account', request.url))
}
