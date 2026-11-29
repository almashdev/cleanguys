import { NextResponse } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { getAdminUser } from '@/lib/admin'
import { createClient } from '@/lib/supabase/server'

export type AdminAuth =
  | { ok: true; db: SupabaseClient; user: User }
  | { ok: false; response: NextResponse }

/**
 * Every Admin route handler starts with this. It returns the signed-in
 * Admin's own client, so RLS checks the Admin role again on every query.
 */
export async function requireAdmin(): Promise<AdminAuth> {
  const db = await createClient()
  const user = await getAdminUser(db)
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  return { ok: true, db, user }
}
