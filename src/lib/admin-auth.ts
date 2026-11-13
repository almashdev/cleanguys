import { NextResponse } from 'next/server'
import { staff } from '@/server/session'

// Admin API routes: the caller must be a signed-in Admin (hub single sign-on with the second step). The old
// `admin_auth=1` cookie, which anyone could set by hand, is gone.
export async function requireAdminApi(): Promise<NextResponse | null> {
  const s = await staff()
  if (!s) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (s.role !== 'admin') return NextResponse.json({ error: 'This is for administrators.' }, { status: 403 })
  return null
}
