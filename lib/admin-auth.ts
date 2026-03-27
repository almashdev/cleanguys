import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'

export async function requireAdminCookie() {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return null
}

export function requireAdminCookieFromRequest(request: NextRequest) {
  if (request.cookies.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return null
}
